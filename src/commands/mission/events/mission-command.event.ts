import { prismaClient } from '@common/clients/prisma.client';
import { IEvent } from '@common/interfaces/event.interface';
import { Missions, Prisma } from '@common/prisma/generated/client';
import { Logger } from '@common/utils/logger.utils';
import { CronJob } from 'cron';
import { format } from 'date-fns';
import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { isNil } from 'lodash';
import { FreeWorkJob, FreeWorkJobs } from '../interfaces/free-work-jobs.interface';
import { MissionNotification, MissionToTrack } from '../interfaces/mission-notification.interface';
import { PyloteJobs } from '../interfaces/pylote-jobs.interface';

/**
 * @description A mission search with the missions already sent for it.
 */
type MissionSearch = Prisma.MissionsGetPayload<{ include: { treaty: true } }>;

export class MissionCommandEvent implements IEvent {
	private readonly logger = new Logger('MISSION');

	public async startCronJobs(client: Client): Promise<void> {
		const crontab = process.env.MISSION_CRON;
		if (isNil(crontab)) throw new Error('Crontab for mission not found');

		// Skip ticks while the previous run is not finished, to avoid sending the same mission twice
		CronJob.from({
			cronTime: crontab,
			onTick: async () => {
				try {
					await this.sendMissionNotification(client);
				} catch (error) {
					this.logger.error('Run failed', error);
				}
			},
			waitForCompletion: true,
			start: true
		});
		this.logger.info(`Cron job started with crontab "${crontab}"`);
	}

	/**
	 * @description Process every mission search; an error on one search does not stop the others.
	 */
	public async sendMissionNotification(client: Client): Promise<void> {
		const allMissionSearch = await prismaClient.missions.findMany({ include: { treaty: true } });
		if (allMissionSearch.length === 0) return;

		for (const missionSearch of allMissionSearch) {
			try {
				await this.sendMissionSearchNotifications(client, missionSearch);
			} catch (error) {
				this.logger.error(`Error while processing mission search ${missionSearch.id}`, error);
			}
		}
	}

	/**
	 * @description Fetch the missions matching one search and send the ones not sent yet to its own channel.
	 */
	private async sendMissionSearchNotifications(client: Client, missionSearch: MissionSearch): Promise<void> {
		const channel = client.channels.cache.find(
			(channel: any) => channel.id === missionSearch.channelId
		) as TextChannel;

		if (isNil(channel)) {
			this.logger.error(`Channel ${missionSearch.channelId} not found for mission search ${missionSearch.id}`);
			return;
		}

		const treatyIds = missionSearch.treaty.map((t) => t.missionTreatyId);
		const missionToSend = (await this.getFreeWorkMissions(missionSearch)).filter((m) => !treatyIds.includes(m.id));
		const embedMessages = this.createEmbeds(missionToSend);

		// Discord accepts at most 10 embeds per message
		while (embedMessages.length > 0) {
			await channel.send({
				embeds: embedMessages.splice(0, 10),
				content: 'Nouvelle mission disponible ! 🚀'
			});
		}

		// Send first, then mark as treated: a failed send is retried on the next run
		await this.saveTreastyMission(missionToSend, missionSearch);

		for (const mission of missionToSend) {
			this.logger.info(`Mission sent to #${channel.name}: ${mission.name} (${mission.url})`);
		}

		this.logger.info(
			`Mission search ${missionSearch.id}: ${missionToSend.length} mission(s) sent to #${channel.name}`
		);
	}

	private createEmbeds(missions: MissionNotification[]): EmbedBuilder[] {
		const valToReturn: EmbedBuilder[] = [];

		for (const mission of missions) {
			const embed = new EmbedBuilder()
				.setColor(mission.from === 'pylote' ? '#8FFFD0' : '#F76C01')
				.setTitle(`➡️ ${mission.name}`)
				.setURL(mission.url)
				.setDescription('ℹ️ Informations :')
				.setFields([
					{ name: 'Durée', value: `${mission.durationMonth} mois`, inline: true },
					{ name: 'Ville', value: `${mission.city}`, inline: true },
					{ name: 'Plateforme', value: `${mission.platform}`, inline: true },
					{ name: 'Date', value: `${format(new Date(mission.date), 'dd/MM/yyyy')}`, inline: true }
				])
				.setTimestamp();

			if (mission.from === 'freework') {
				embed.setImage(mission.iconUrl as string);

				if (!isNil(mission.description)) {
					embed.setDescription(
						mission.description.length > 100 ? mission.description.slice(0, 100) : mission.description
					);
				}

				if (!isNil(mission.skills) && mission.skills?.length > 0) {
					embed.addFields({ name: 'Compétences', value: mission.skills?.join(', ') });
				}
			}

			valToReturn.push(embed);
		}

		return valToReturn;
	}

	/**
	 * @description Fetch the latest Free-Work missions matching the keywords of one search, without its forbidden words.
	 */
	private async getFreeWorkMissions(missionSearch: Missions): Promise<MissionNotification[]> {
		if (isNil(process.env.FREE_WORK_URL)) return [];

		const response = await fetch(
			`${process.env.FREE_WORK_URL}?contracts=contractor&searchKeywords=${missionSearch.words.join(',')}&order=date&page=1&itemsPerPage=20`
		);

		if (!response.ok) {
			throw new Error(`Free-Work API answered ${response.status} ${response.statusText}`);
		}

		const jobs = (await response.json()) as FreeWorkJobs;

		return jobs['hydra:member']
			.filter((job) => this.checkNotContainForbiddenWord(job, missionSearch.forbiddenWords))
			.map((job) => ({
				id: `${job.id}`,
				from: 'freework',
				name: job.title,
				date: job.createdAt,
				city: job.location.label,
				platform: 'FreeWork',
				description: job?.description,
				iconUrl: job?.company?.logo?.medium,
				skills: job?.skills.map((v) => v.name),
				durationMonth: job?.durationValue ? `${job?.durationValue} ${job?.durationPeriod}` : 'Non mentionné',
				url: `https://www.free-work.com/fr/tech-it/${job.job.slug}/job-mission/${job.slug}`
			}));
	}

	/**
	 * @deprecated Pylote is not implemented yet
	 */
	private async getPyloteMission(): Promise<MissionToTrack[]> {
		const valToReturn: MissionToTrack[] = [];
		const allMissionSearch = await prismaClient.missions.findMany();

		if (!isNil(process.env.PYLOTE_URL) && !isNil(allMissionSearch)) {
			const response = await fetch(process.env.PYLOTE_URL);
			const jobs = (await response.json()) as PyloteJobs[];

			for (const missionSearch of allMissionSearch) {
				const toReturn: MissionToTrack = { channelId: missionSearch.channelId, missions: [] };

				for (const job of jobs) {
					if (
						missionSearch.words.find((w) => job.Title.toLocaleLowerCase().includes(w.toLocaleLowerCase()))
					) {
						toReturn.missions.push({
							id: job.id,
							from: 'pylote',
							name: job.Title,
							url: job.URL,
							date: job.Date,
							city: job.Ville,
							platform: job.Plateforme,
							durationMonth: job.Durée_mois
						});
					}
				}

				valToReturn.push(toReturn);
			}
		}

		return valToReturn;
	}

	private checkNotContainForbiddenWord(job: FreeWorkJob, forbiddenWords: string[]): boolean {
		if (forbiddenWords.length === 0) return true;

		for (const forbiddenWord of forbiddenWords) {
			if (job.title.toLocaleLowerCase().includes(forbiddenWord.toLocaleLowerCase())) {
				return false;
			}
		}

		return true;
	}

	/**
	 * @description Save the mission in the database if it's not already saved
	 */
	private async saveTreastyMission(missionToSend: MissionNotification[], missionSearch: Missions): Promise<void> {
		if (missionToSend.length > 0) {
			await prismaClient.treatyMission.createMany({
				data: missionToSend.map((m) => ({
					createdAt: new Date(),
					updatedAt: new Date(),
					url: m?.url,
					name: m?.name,
					missionTreatyId: m.id,
					missionId: missionSearch.id
				}))
			});
		}
	}
}
