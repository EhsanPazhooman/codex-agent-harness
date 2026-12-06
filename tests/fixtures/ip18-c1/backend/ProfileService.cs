namespace ProfileFixture;

public sealed class ProfileService(ProfileRepository repository)
{
    public ProfileDto? Get(string id) =>
        repository.Find(id) is { } profile ? new(profile.Id, profile.Name) : null;
}
