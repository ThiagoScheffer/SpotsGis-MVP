using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite;
using Spots.Api.Data;
using Spots.Api.Controllers;


var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddControllers()
    .AddApplicationPart(typeof(SpotsController).Assembly);

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

builder.Services.AddCors(opt =>
{
    opt.AddPolicy("dev", p =>
        p.WithOrigins("http://localhost:5173")
         .AllowAnyHeader()
         .AllowAnyMethod());
});

var cs = builder.Configuration.GetConnectionString("Default")
    ?? throw new InvalidOperationException("Missing ConnectionStrings:Default in appsettings.json/appsettings.Development.json");

builder.Services.AddDbContext<AppDbContext>(options =>
{
    options.UseNpgsql(cs, o => o.UseNetTopologySuite());
});

var app = builder.Build();

app.UseSwagger();
app.UseSwaggerUI();

app.UseRouting();
app.UseCors("dev");

// Apply migrations on startup
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.Migrate();
}

app.UseEndpoints(endpoints =>
{
    endpoints.MapControllers();

//trying to find why there is a 404 on api click-map
    endpoints.MapGet("/ping", () => Results.Ok("pong"));

    endpoints.MapGet("/_routes", (IEnumerable<EndpointDataSource> sources) =>
    {
        var routes = sources
            .SelectMany(s => s.Endpoints)
            .OfType<RouteEndpoint>()
            .Select(e => e.RoutePattern.RawText)
            .OrderBy(x => x)
            .ToArray();

        return Results.Ok(routes);
    });
});

app.Run();