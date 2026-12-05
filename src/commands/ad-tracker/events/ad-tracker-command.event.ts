import { prismaClient } from '@common/clients/prisma.client';
import { IEvent } from '@common/interfaces/event.interface';
import { AdTrackers, AdTrackerType, Prisma, TreatyAdTracker } from '@common/prisma/generated/client';
import { Logger } from '@common/utils/logger.utils';
import { CronJob } from 'cron';
import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { isNil } from 'lodash';
import { Ad } from '../types/ad.type';
import { ImmoNotaryProvider } from './providers/immo-notary.provider';
import { LbcTrackerProvider } from './providers/lbc-tracker.provider';
import { OuestfranceImmoTrackerProvider } from './providers/ouestfrance-immo-tracker.provider';

export class AdTrackerCommandEvent implements IEvent {
	private readonly logger = new Logger('AD TRACKER');
	private lbcTrackerProvider = new LbcTrackerProvider();
	private immoNotaryProvider = new ImmoNotaryProvider();
	private ouestfranceImmoTrackerProvider = new OuestfranceImmoTrackerProvider();

	public async startCronJobs(client: Client): Promise<void> {
		const crontab = process.env.AD_TRACKER_CRON;
		if (isNil(crontab)) throw new Error('Crontab for ad tracker not found');

		// Scraping can last longer than the cron interval: skip ticks while the previous run is not finished
		CronJob.from({
			cronTime: crontab,
			onTick: async () => {
				try {
					await this.sendAdsNotifications(client);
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
	 * @description Process every ad tracker; an error on one tracker does not stop the others.
	 */
	private async sendAdsNotifications(client: Client): Promise<void> {
		let nbMessage = 0;
		const startedAt = Date.now();
		const allAdTracker = await prismaClient.adTrackers.findMany({
			include: { TreatyAdTracker: true }
		});

		this.logger.info(`Run started for ${allAdTracker.length} tracker(s)`);

		for (const adTracker of allAdTracker) {
			try {
				nbMessage += await this.sendAdTrackerNotifications(client, adTracker);
			} catch (error) {
				// The tracker was deleted (/ad-tracker disabled) while its ads were being scraped
				if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
					this.logger.warn(`Tracker "${adTracker.name}" deleted during the run, skipped`);
					continue;
				}

				this.logger.error(`Error while processing tracker "${adTracker.name}"`, error);
			}
		}

		this.logger.info(`Run finished: ${nbMessage} ad(s) sent in ${Math.round((Date.now() - startedAt) / 1000)}s`);
	}

	/**
	 * @description Scrape the ads of one ad tracker and send the ones not sent yet to its channel.
	 * @returns The number of messages sent
	 */
	private async sendAdTrackerNotifications(client: Client, adTracker: AdTrackers): Promise<number> {
		let nbMessage = 0;
		const ads = await this.getAds(adTracker);

		const channel = client.channels.cache.find((channel: any) => channel.id === adTracker.channelId) as TextChannel;

		if (isNil(channel)) {
			this.logger.error(`Channel ${adTracker.channelId} not found for tracker "${adTracker.name}"`);
			return nbMessage;
		}

		for await (const ad of ads) {
			const treatyAd = await prismaClient.treatyAdTracker.findFirst({
				where: { adTrackerId: adTracker.id, url: ad.url }
			});

			if (!treatyAd) {
				const embedMessage = this.createEmbeds(ad, adTracker.type);

				// Send first, then mark as treated: a failed send (e.g. missing channel access) is retried next run
				await channel.send({
					embeds: [embedMessage],
					content: `New ads for research : ${adTracker.name} 🚀`
				});
				await this.saveTreatyAds(ad, adTracker.id);
				nbMessage++;

				this.logger.info(
					`Ad sent for "${adTracker.name}" to #${channel.name}: ${ad.title} (${this.getUrl(ad.url, adTracker.type)})`
				);
			}
		}

		this.logger.info(
			`Tracker "${adTracker.name}" (${adTracker.type}): ${ads.length} ad(s) found, ${nbMessage} new sent`
		);

		return nbMessage;
	}

	/**
	 * @description Get ads from ad tracker
	 */
	private async getAds(adTracker: AdTrackers): Promise<Ad[]> {
		switch (adTracker.type) {
			case 'LBC':
				return await this.lbcTrackerProvider.getAds(adTracker);
			case 'OUEST_FRANCE_IMMO':
				return await this.ouestfranceImmoTrackerProvider.getAds(adTracker);
			case 'IMMOBILIER_NOTAIRE':
				return await this.immoNotaryProvider.getAds(adTracker);

			default:
				throw new Error('[ADS TRACKER EVENT] - Type not found');
		}
	}

	/**
	 * @description Save ads treaty in database
	 */
	private async saveTreatyAds(ad: Ad, adTrackerId: number): Promise<TreatyAdTracker> {
		return prismaClient.treatyAdTracker.create({
			data: {
				url: ad.url,
				adTrackerId,
				price: ad.price,
				title: ad.title,
				imageUrl: ad.img,
				location: ad.location,
				pricePerM2: ad.pricePerM2
			}
		});
	}

	/**
	 * @description Create embeds for discord message
	 */
	private createEmbeds(ad: Ad, type: AdTrackerType): EmbedBuilder {
		const price = ad.pricePerM2 ? `${ad.price} | ${ad.pricePerM2}` : `${ad.price}`;

		const embed = new EmbedBuilder()
			.setColor('#f56b2a')
			.setTitle(`➡️ ${ad.title}`)
			.setURL(this.getUrl(ad.url, type))
			.setFields([
				{ name: 'Prix', value: price, inline: true },
				{ name: 'Ville', value: `${ad.location}`, inline: true }
			])
			.setTimestamp();

		if (!isNil(ad.img)) {
			embed.setImage(ad.img);
		}

		return embed;
	}

	/**
	 * @description Get the url for the ad tracker
	 */
	private getUrl(url: string | null, adTrackerType: AdTrackerType): string {
		switch (adTrackerType) {
			case 'LBC':
				return `https://www.leboncoin.fr${url}`;
			case 'OUEST_FRANCE_IMMO':
				return `https://www.ouestfrance-immo.com/${url}`;
			case 'IMMOBILIER_NOTAIRE':
				return url as string;
			default:
				throw new Error('[ADS TRACKER EVENT] - Type not found for set url');
		}
	}
}
