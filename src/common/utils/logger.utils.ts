/**
 * @description Log levels supported by the logger, mapped to the matching console method.
 */
type LogLevel = 'info' | 'warn' | 'error';

/**
 * @description Minimal logger writing one line per event, prefixed with an ISO timestamp, the level and a context
 * (e.g. `[2026-12-05T20:00:00.000Z] INFO  [AD TRACKER] 2 ads sent for "Maison Nantes"`).
 * One line per event keeps `docker compose logs` readable and greppable. Errors are printed after the line.
 */
export class Logger {
	constructor(private readonly context: string) {}

	/**
	 * @description Log a normal event (cron run, notification sent, command executed…).
	 */
	public info(message: string): void {
		this.write('info', message);
	}

	/**
	 * @description Log an unexpected but handled situation.
	 */
	public warn(message: string, error?: unknown): void {
		this.write('warn', message, error);
	}

	/**
	 * @description Log a failure, with the error (and its stack) when given.
	 */
	public error(message: string, error?: unknown): void {
		this.write('error', message, error);
	}

	/**
	 * @description Format and print the line on the console method of the level.
	 */
	private write(level: LogLevel, message: string, error?: unknown): void {
		const line = `[${new Date().toISOString()}] ${level.toUpperCase().padEnd(5)} [${this.context}] ${message}`;

		if (error === undefined) {
			console[level](line);
		} else {
			console[level](line, error);
		}
	}
}
