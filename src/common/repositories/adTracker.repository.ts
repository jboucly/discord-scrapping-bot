import { prismaClient } from '@common/clients/prisma.client';
import { AdTrackerLocalStorage, AdTrackers, AdTrackerType, Prisma } from '@common/prisma/generated/client';

export class AdTrackerRepository {
	public findMany(
		where: Prisma.AdTrackersWhereInput
	): Promise<(AdTrackers & { AdTrackerLocalStorage: AdTrackerLocalStorage | null })[]> {
		return prismaClient.adTrackers.findMany({
			where,
			include: { AdTrackerLocalStorage: true }
		});
	}

	public async delete(adTrackerIdToRemove: number): Promise<void> {
		await prismaClient.adTrackers.deleteMany({
			where: {
				id: adTrackerIdToRemove
			}
		});
	}

	public findAdTrackerByUserIdAndName(userId: string, name: string) {
		return prismaClient.adTrackers.findFirst({
			where: {
				name,
				userId
			}
		});
	}

	public async saveOrUpdateAdTrackerMotorImmo(adTracker: Partial<AdTrackers>, query: string): Promise<void> {
		await prismaClient.adTrackers.upsert({
			where: {
				id: adTracker.id ?? 0
			},
			update: {
				url: adTracker.url as string,
				channelId: adTracker.channelId as string,
				AdTrackerLocalStorage: {
					delete: {
						adTrackerId: adTracker.id
					},
					create: {
						key: 'query',
						value: query
					}
				}
			},
			create: {
				url: adTracker.url as string,
				name: adTracker.name as string,
				userId: adTracker.userId as string,
				type: adTracker.type as AdTrackerType,
				channelId: adTracker.channelId as string,
				AdTrackerLocalStorage: {
					create: {
						key: 'query',
						value: query
					}
				}
			}
		});
	}
}
