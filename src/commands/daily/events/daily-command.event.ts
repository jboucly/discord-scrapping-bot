import { prismaClient } from '@common/clients/prisma.client';
import { IEvent } from '@common/interfaces/event.interface';
import { Daily } from '@common/prisma/generated/client';
import { Logger } from '@common/utils/logger.utils';
import { CronJob } from 'cron';
import { Client, TextChannel } from 'discord.js';
import { isNil } from 'lodash';

export class DailyCommandEvent implements IEvent {
	private readonly logger = new Logger('DAILY');

	public async startCronJobs(client: Client): Promise<void> {
		const cronData = await prismaClient.daily.findMany();

		if (!isNil(cronData)) {
			cronData.forEach((daily: Daily) => {
				const cron = new CronJob(daily.crontab, async () => {
					const channel = client.channels.cache.find(
						(channel: any) => channel.id === daily.channelId
					) as TextChannel;

					if (isNil(channel)) {
						this.logger.error(`Channel ${daily.channelId} not found for daily ${daily.id}`);
						return;
					}

					try {
						await channel.send(daily.message);
						this.logger.info(`Daily ${daily.id} sent to #${channel.name}`);
					} catch (error) {
						this.logger.error(`Daily ${daily.id} could not be sent to #${channel.name}`, error);
					}
				});

				cron.start();
			});

			this.logger.info(`${cronData.length} daily cron job(s) started`);
		}
	}
}
