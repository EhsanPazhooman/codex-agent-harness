using System.Text.Json;
using ProfileFixture;

static void Verify(bool condition, string criterion)
{
    if (!condition) throw new InvalidOperationException(criterion);
    Console.WriteLine("PASS " + criterion);
}

var repository = new ProfileRepository();
var service = new ProfileService(repository);
repository.Save(new Profile("u1", "Ada"));
Verify(service.Get("missing") is null, "Unknown profile is absent");
var dto = service.Get("u1") ?? throw new InvalidOperationException("Missing seeded profile");
using var document = JsonDocument.Parse(JsonSerializer.Serialize(dto));
Verify(document.RootElement.GetProperty("id").GetString() == "u1", "API preserves the ID");
Verify(document.RootElement.GetProperty("name").GetString() == "Ada", "API preserves the legacy name");
