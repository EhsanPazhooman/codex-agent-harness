namespace ProfileFixture;

public sealed class ProfileRepository
{
    private readonly Dictionary<string, Profile> profiles = new(StringComparer.Ordinal);

    public void Save(Profile profile) => profiles[profile.Id] = profile;
    public Profile? Find(string id) => profiles.GetValueOrDefault(id);
}
