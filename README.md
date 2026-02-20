# Spots MVP (Map-driven web app)

A greenfield, map-first MVP where users can view “spots” in the current map viewport and add new spots by clicking on the map.

This project was built end-to-end to practice shipping a pragmatic MVP: full-stack API + database + mapping UI + basic DX (Swagger, migrations, local env setup).

## Features (MVP)

* **Map UI (Mapbox)** with pan/zoom
* **Viewport query**: load spots only for the visible map area (bbox)
* **Create spot**: click map to pick coordinates, fill form, submit
* **Select spot**: click a point to view details in a side panel
* **Clustered points** at low zoom levels (Mapbox clustering)
* **Swagger** for API exploration

## Tech stack

**Backend**

* .NET (C#) Web API
* Entity Framework Core
* PostgreSQL + PostGIS (spatial database)
* NetTopologySuite (geometry types)
* Swagger (OpenAPI)

**Frontend**

* React + TypeScript (Vite)
* Mapbox GL JS

**Dev tooling**

* Docker Compose (database)
* EF Core migrations
* Local `.env` for frontend config

## Architecture overview

* Frontend renders a Mapbox map and listens for `moveend` events.
* On map movement, the app calculates the map bounds and calls the API:

  * `GET /api/spots?bbox=minLng,minLat,maxLng,maxLat`
* Backend uses PostGIS geometry and `Intersects` to filter spots inside the bbox polygon.
* Frontend displays returned spots using a GeoJSON source + layers.

---

# Getting started (local dev)

## Prerequisites

* Docker Desktop
* Node.js 18+
* .NET SDK (project targets `net10.0` in `.csproj` — ensure your installed SDK supports it)

> If you don’t have .NET 10 SDK, switch `TargetFramework` to `net8.0` in `Spots.Api.csproj` (recommended for most people).

---

## 1) Start the database (PostGIS)

From the repo root:

```bash
docker compose up -d
```

You should have PostgreSQL listening on `localhost:5432`.

---

## 2) Backend setup

Go to backend:

```bash
cd backend/Spots.Api
```

### Connection string

Set in `appsettings.Development.json`:

```json
{
  "ConnectionStrings": {
    "Default": "Host=localhost;Port=5432;Database=spots;Username=spots;Password=spots"
  }
}
```

### Migrations

Run:

```bash
dotnet ef migrations add InitialCreate
dotnet ef database update
```

### Run API

```bash
dotnet run
```

Useful URLs:

* Swagger: `http://localhost:<backendPort>/swagger`
* Health test: `http://localhost:<backendPort>/ping`

---

## 3) Frontend setup

Go to frontend:

```bash
cd ../../frontend/spots-web
npm install
```

### Environment variables

Create `frontend/spots-web/.env`:

```env
VITE_MAPBOX_TOKEN=pk.your_token_here
VITE_API_BASE=http://localhost:5163
```

> Do not commit `.env` to GitHub.

### Run frontend

```bash
npm run dev
```

Open:

* `http://localhost:5173`

---

# API

## GET /api/spots

Query spots within a bounding box.

Example:

```http
GET /api/spots?bbox=174.75,-36.87,174.76,-36.85
```

Response (example):

```json
[
  {
    "id": "…",
    "name": "Library",
    "category": "study",
    "description": "Quiet spot",
    "lng": 174.7633,
    "lat": -36.8485,
    "createdUtc": "2026-02-20T00:00:00Z"
  }
]
```

## POST /api/spots

Create a new spot.

```json
{
  "name": "New Spot",
  "category": "study",
  "description": "Nice place",
  "lng": 174.7633,
  "lat": -36.8485
}
```

---

# Data model (simplified)

`Spot`

* `Id` (GUID)
* `Name` (string)
* `Category` (string)
* `Description` (string?)
* `Location` (PostGIS geometry Point, SRID 4326)
* `CreatedUtc` (DateTime)

---

# Key UX notes

* “Pick location” updates on **map click** (not on scroll).
  Scroll/zoom only changes the viewport + triggers loading.
* Points are rendered using a GeoJSON source + layers (more efficient than many DOM markers).

---

# Challenges & problems I hit (and how I fixed them)

### 1) Swagger compile error: `AddSwaggerGen` not found

**Symptom**

* Build failed with: `IServiceCollection does not contain a definition for AddSwaggerGen`

**Cause**

* Swagger generator package wasn’t installed.

**Fix**

* Installed Swashbuckle:

  ```bash
  dotnet add package Swashbuckle.AspNetCore
  ```

**Takeaway**

* Some templates include Swagger by default; others require explicit packages depending on project setup.

---

### 2) Database error: `The ConnectionString property has not been initialized`

**Symptom**

* Startup or migrations failed with empty server/database info.

**Cause**

* Connection string key missing or not being loaded from `appsettings.Development.json`.

**Fix**

* Added `ConnectionStrings:Default` and threw a clear error if missing:

  ```csharp
  var cs = builder.Configuration.GetConnectionString("Default")
           ?? throw new InvalidOperationException("Missing ConnectionStrings:Default");
  ```

**Takeaway**

* Always fail fast with a helpful message for config problems.

---

### 3) Mapbox error: “An API access token is required”

**Symptom**

* React crashed; Mapbox GL wouldn’t initialize.

**Cause**

* Vite env var wasn’t loaded (missing `.env`, wrong name, or dev server not restarted).

**Fix**

* Added `.env` with `VITE_MAPBOX_TOKEN=...`
* Restarted `npm run dev` (Vite loads env vars on startup)

**Takeaway**

* With Vite, env vars must start with `VITE_`, and you must restart the dev server.

---

### 4) Map appeared blank / squeezed / off-screen

**Symptom**

* Map rendered but was compacted to one side or partially off-screen.

**Cause**

* Default Vite template CSS sets `#root` max-width and centers content, which conflicts with full-viewport layouts.

**Fix**

* Removed template `#root { max-width… padding… }` rules
* Ensured:

  ```css
  html, body, #root { height: 100%; margin: 0; }
  ```
* Forced map container to fill available space:

  ```tsx
  <div ref={mapDivRef} style={{ width: "100%", height: "100%" }} />
  ```

**Takeaway**

* Layout/CSS can “break” maps even when the code is correct. Always verify container size.

---

### 5) API route 404: `/api/spots` returned Not Found

**Symptom**

* Frontend requests worked (CORS ok, server responds) but `/api/spots` returned 404.
* `/ping` returned OK.

**Cause**

* Controller file wasn’t inside the **actual running project folder**, so it wasn’t compiled/discovered.

**Fix**

* Moved controller into `backend/Spots.Api/Controllers/SpotsController.cs`
- simple but not obvious right? - seens that worked at beginning than stopped working (magic)

**Takeaway**

* If an endpoint is 404 but the app is running, confirm the controller is in the correct project and included in build.

---

# What I’d improve next (post-MVP)

* Add **edit/delete** with ownership (auth)
* Add **category filtering** and search query param
* Add **“near me”** feature (distance query in PostGIS)
* Add **seed data** endpoint or script for easy demo
* Add **basic tests** (API integration tests + frontend smoke test)
* Add deployment (e.g., simple cloud hosting + DB provisioning)

---

# Notes for reviewers

This project intentionally prioritizes:

* End-to-end shipping (DB → API → UI)
* Lean scope with working vertical slices
* Practical debugging and tradeoff decisions (config, routing, CSS layout issues)

---

## 🖼️ Application Screenshots

![Application Screenshot](image1.png)

