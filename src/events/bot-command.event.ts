import { AdTrackerCommandEvent } from '@commands/ad-tracker/events/ad-tracker-command.event';
import { Logger } from '@common/utils/logger.utils';
import { Client, Collection, Events, RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';
import { Commands } from '../commands';
import { DailyCommandEvent } from '../commands/daily/events/daily-command.event';
import { MissionCommandEvent } from '../commands/mission/events/mission-command.event';

export class BotCommandEvent {
	private collection!: Collection<
		string,
		{
			data: RESTPostAPIChatInputApplicationCommandsJSONBody;
			execute: (interaction: any, client: Client) => Promise<void>;
		}
	>;

	private readonly logger = new Logger('COMMAND');

	constructor(
		private readonly client: Client,
		private readonly dailyCommandService: DailyCommandEvent = new DailyCommandEvent(),
		private readonly missionCommandService: MissionCommandEvent = new MissionCommandEvent(),
		private readonly adTrackerCommandEvent: AdTrackerCommandEvent = new AdTrackerCommandEvent()
	) {}

	public init(): void {
		this.setCollection();
		this.setCommandEvent();
	}

	private setCollection(): void {
		this.collection = new Collection();

		Commands.forEach((c) => {
			this.collection.set(c.data.name, c);

			// Start cron jobs
			switch (c.data.name) {
				case 'daily':
					this.dailyCommandService.startCronJobs(this.client);
					break;
				case 'mission':
					this.missionCommandService.startCronJobs(this.client);
					break;
				case 'ad-tracker':
					this.adTrackerCommandEvent.startCronJobs(this.client);
					break;
			}
		});
	}

	private setCommandEvent(): void {
		this.client.on(Events.InteractionCreate, async (interaction) => {
			if (!interaction.isChatInputCommand()) return;
			const command = this.collection.get(interaction.commandName);

			if (!command) {
				this.logger.error(`No command matching ${interaction.commandName} was found`);
				return;
			}

			const subcommand = interaction.options.getSubcommand(false);
			const name = `/${interaction.commandName}${subcommand ? ` ${subcommand}` : ''}`;
			this.logger.info(`${name} by ${interaction.user.tag} in channel ${interaction.channelId}`);

			try {
				await (command as any).execute(interaction, this.client);
			} catch (error) {
				this.logger.error(`${name} failed`, error);
				await interaction.reply({
					content: 'There was an error while executing this command!',
					ephemeral: true
				});
			}
		});
	}
}
