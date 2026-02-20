using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite;
using NetTopologySuite.Geometries;
using Spots.Api.Data;

namespace Spots.Api.Controllers;

[ApiController]
[Route("api/spots")]
public class SpotsController : ControllerBase
{
    private readonly AppDbContext _db;
    private static readonly GeometryFactory Geo =
        NtsGeometryServices.Instance.CreateGeometryFactory(srid: 4326);

    public SpotsController(AppDbContext db) => _db = db;

    // GET /api/spots?bbox=minLng,minLat,maxLng,maxLat
    [HttpGet]
    public async Task<ActionResult<List<SpotDto>>> Get([FromQuery] string? bbox)
    {
        IQueryable<Spot> q = _db.Spots.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(bbox))
        {
            var parts = bbox.Split(',', StringSplitOptions.TrimEntries);
            if (parts.Length != 4) return BadRequest("bbox must be minLng,minLat,maxLng,maxLat");

            if (!double.TryParse(parts[0], out var minLng) ||
                !double.TryParse(parts[1], out var minLat) ||
                !double.TryParse(parts[2], out var maxLng) ||
                !double.TryParse(parts[3], out var maxLat))
                return BadRequest("bbox values must be numbers");

            var env = new Envelope(minLng, maxLng, minLat, maxLat);
            var poly = Geo.ToGeometry(env); // polygon
            poly.SRID = 4326;

            q = q.Where(s => s.Location.Intersects(poly));
        }

        var results = await q
            .OrderByDescending(s => s.CreatedUtc)
            .Take(200) // MVP safety limit
            .Select(s => new SpotDto
            {
                Id = s.Id,
                Name = s.Name,
                Category = s.Category,
                Description = s.Description,
                Lng = s.Location.X,
                Lat = s.Location.Y,
                CreatedUtc = s.CreatedUtc
            })
            .ToListAsync();

        return results;
    }

    // POST /api/spots
    [HttpPost]
    public async Task<ActionResult<SpotDto>> Create(CreateSpotRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name)) return BadRequest("Name required");
        if (string.IsNullOrWhiteSpace(req.Category)) return BadRequest("Category required");

        var spot = new Spot
        {
            Name = req.Name.Trim(),
            Category = req.Category.Trim(),
            Description = string.IsNullOrWhiteSpace(req.Description) ? null : req.Description.Trim(),
            Location = Geo.CreatePoint(new Coordinate(req.Lng, req.Lat))
        };

        _db.Spots.Add(spot);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(Get), new { id = spot.Id }, new SpotDto
        {
            Id = spot.Id,
            Name = spot.Name,
            Category = spot.Category,
            Description = spot.Description,
            Lng = spot.Location.X,
            Lat = spot.Location.Y,
            CreatedUtc = spot.CreatedUtc
        });
    }
}

public record SpotDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";
    public string Category { get; set; } = "";
    public string? Description { get; set; }
    public double Lng { get; set; }
    public double Lat { get; set; }
    public DateTime CreatedUtc { get; set; }
}

public record CreateSpotRequest(string Name, string Category, string? Description, double Lng, double Lat);