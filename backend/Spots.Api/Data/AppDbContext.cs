using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;

namespace Spots.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<Spot> Spots => Set<Spot>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Spot>(e =>
        {
            e.HasKey(x => x.Id);
            e.Property(x => x.Name).HasMaxLength(120).IsRequired();
            e.Property(x => x.Category).HasMaxLength(50).IsRequired();

            // Store spatial point (SRID 4326 = lat/lng)
            e.Property(x => x.Location)
             .HasColumnType("geometry(Point,4326)")
             .IsRequired();
        });
    }
}

public class Spot
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string Category { get; set; } = "";
    public string? Description { get; set; }

    public Point Location { get; set; } = default!;
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}