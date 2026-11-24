import type { XApiProfile } from '../integrations/x-api/x-api-client.service.js';
import { XApiClientService } from '../integrations/x-api/x-api-client.service.js';
import type { XProfile } from './x-profile.model.js';
import { XProfileRepository } from './x-profile.repository.js';
import { XProfileService } from './x-profile.service.js';

describe('XProfileService', () => {
  const now = new Date('2026-11-24T00:00:00.000Z');
  const dayMilliseconds = 24 * 60 * 60 * 1000;
  const cachedProfile: XProfile = {
    xUserId: '123456789',
    username: 'official',
    displayName: '公式アカウント',
    profileImageUrl: 'https://pbs.twimg.com/profile_images/123/icon.jpg',
    fetchedAt: new Date(now.getTime() - 179 * dayMilliseconds),
  };
  const refreshedProfile: XApiProfile = {
    xUserId: cachedProfile.xUserId,
    username: cachedProfile.username,
    displayName: cachedProfile.displayName,
    profileImageUrl: 'https://pbs.twimg.com/profile_images/123/new-icon.jpg',
  };

  let findByUsername: ReturnType<typeof vi.fn>;
  let upsert: ReturnType<typeof vi.fn>;
  let getProfileByUsername: ReturnType<typeof vi.fn>;
  let service: XProfileService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    findByUsername = vi.fn().mockResolvedValue(cachedProfile);
    upsert = vi.fn(async (profile: XProfile) => profile);
    getProfileByUsername = vi.fn().mockResolvedValue(refreshedProfile);
    service = new XProfileService(
      {
        findByUsername,
        upsert,
      } as unknown as XProfileRepository,
      {
        getProfileByUsername,
      } as unknown as XApiClientService,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses an X profile icon cached less than 180 days ago', async () => {
    await expect(service.getByUsername('@Official')).resolves.toEqual({
      status: 'cached',
      profile: cachedProfile,
    });
    expect(findByUsername).toHaveBeenCalledWith('official');
    expect(getProfileByUsername).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('refreshes an X profile icon when the cache reaches 180 days', async () => {
    const expiredProfile = {
      ...cachedProfile,
      fetchedAt: new Date(now.getTime() - 180 * dayMilliseconds),
    };
    findByUsername.mockResolvedValueOnce(expiredProfile);

    await expect(service.getByUsername('official')).resolves.toEqual({
      status: 'refreshed',
      profile: {
        ...refreshedProfile,
        fetchedAt: now,
      },
    });
    expect(getProfileByUsername).toHaveBeenCalledWith('official');
    expect(upsert).toHaveBeenCalledWith({
      ...refreshedProfile,
      fetchedAt: now,
    });
  });
});
