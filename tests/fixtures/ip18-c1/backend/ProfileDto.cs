using System.Text.Json.Serialization;

namespace ProfileFixture;

public sealed record ProfileDto(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("name")] string Name);
