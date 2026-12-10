using BoneAI.Application.DependencyInjection;
using BoneAI.Infrastructure.DependencyInjection;
using BoneAI.API.Extensions;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

builder.Services.AddApplicationServices();
builder.Services.AddInfrastructureServices(builder.Configuration);

builder.Services.AddControllers()
    .ConfigureApiBehaviorOptions(options =>
    {
        options.InvalidModelStateResponseFactory = context =>
        {
            var errors = context.ModelState.Values
                .SelectMany(v => v.Errors)
                .Select(e => e.ErrorMessage)
                .Where(m => !string.IsNullOrWhiteSpace(m))
                .ToList();

            var message = errors.Count > 0
                ? string.Join("; ", errors)
                : "Invalid request payload.";

            var errorResponse = new BoneAI.API.Models.ErrorResponse
            {
                StatusCode = StatusCodes.Status400BadRequest,
                Message = message,
                TraceId = context.HttpContext.TraceIdentifier,
                Details = null
            };

            return new Microsoft.AspNetCore.Mvc.BadRequestObjectResult(errorResponse);
        };
    });

// Configure Swagger/OpenAPI
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "BoneAI Web API",
        Version = "v1",
        Description = "Backend API for BoneAI - Pediatric Wrist Fracture Detection System"
    });

    var xmlFilename = $"{System.Reflection.Assembly.GetExecutingAssembly().GetName().Name}.xml";
    var xmlPath = Path.Combine(AppContext.BaseDirectory, xmlFilename);
    if (File.Exists(xmlPath))
    {
        options.IncludeXmlComments(xmlPath);
    }
});

var app = builder.Build();

// Configure the HTTP request pipeline.
app.UseGlobalExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/swagger/v1/swagger.json", "BoneAI Web API v1");
        options.RoutePrefix = "swagger";
    });

    // Automatically ensure development database schema and seeded data exist for relational databases
    using var scope = app.Services.CreateScope();
    var dbContext = scope.ServiceProvider.GetRequiredService<BoneAI.Infrastructure.Persistence.BoneAIDbContext>();
    try
    {
        if (dbContext.Database.IsSqlite())
        {
            dbContext.Database.EnsureCreated();
            // Enable WAL mode for smooth concurrent reads/writes with background worker
            dbContext.Database.ExecuteSqlRaw("PRAGMA journal_mode=WAL;");
            dbContext.Database.ExecuteSqlRaw("PRAGMA busy_timeout=5000;");

            // Seed the 3 real AI models via EF Core
            var seedModels = new[]
            {
                new BoneAI.Domain.Entities.AIModel
                {
                    Id = Guid.NewGuid(),
                    ModelKey = "yolov8m",
                    Name = "YOLOv8m Baseline Pediatric Wrist Fracture Detector",
                    Version = "1.0.0",
                    Framework = "Ultralytics",
                    Description = "YOLOv8m trained on pediatric wrist fracture dataset (640x640, balanced accuracy & speed)",
                    IsActive = true,
                    IsAvailable = true,
                    CreatedAt = DateTime.UtcNow
                },
                new BoneAI.Domain.Entities.AIModel
                {
                    Id = Guid.NewGuid(),
                    ModelKey = "yolov8s",
                    Name = "YOLOv8s Lightweight Wrist Fracture Detector",
                    Version = "1.0.0",
                    Framework = "Ultralytics",
                    Description = "YOLOv8s lightweight object detector trained on pediatric wrist fracture X-ray dataset (fast inference, 640x640)",
                    IsActive = true,
                    IsAvailable = true,
                    CreatedAt = DateTime.UtcNow
                },
                new BoneAI.Domain.Entities.AIModel
                {
                    Id = Guid.NewGuid(),
                    ModelKey = "faster-rcnn",
                    Name = "Faster R-CNN ResNet50-FPN Fracture Detector",
                    Version = "1.0.0",
                    Framework = "Torchvision",
                    Description = "Two-stage Faster R-CNN (ResNet50-FPN) trained on pediatric wrist fracture X-ray dataset",
                    IsActive = true,
                    IsAvailable = true,
                    CreatedAt = DateTime.UtcNow
                }
            };

            foreach (var m in seedModels)
            {
                var existing = dbContext.AIModels.FirstOrDefault(x => x.ModelKey == m.ModelKey);
                if (existing == null)
                {
                    dbContext.AIModels.Add(m);
                }
                else
                {
                    existing.Name = m.Name;
                    existing.Version = m.Version;
                    existing.Framework = m.Framework;
                    existing.Description = m.Description;
                    existing.IsActive = true;
                    existing.IsAvailable = true;
                }
            }
            dbContext.SaveChanges();
        }
        else if (dbContext.Database.IsSqlServer())
        {
            dbContext.Database.EnsureCreated();

            const string schemaFixSql = @"
                IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'Analyses')
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Analyses') AND name = 'IsDeleted')
                        ALTER TABLE Analyses ADD IsDeleted BIT NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Analyses') AND name = 'DeletedAt')
                        ALTER TABLE Analyses ADD DeletedAt DATETIME2 NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Analyses') AND name = 'HasGroundTruth')
                        ALTER TABLE Analyses ADD HasGroundTruth BIT NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('Analyses') AND name = 'GroundTruthFileName')
                        ALTER TABLE Analyses ADD GroundTruthFileName NVARCHAR(260) NULL;
                END
                IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'GroundTruthAnnotations')
                BEGIN
                    CREATE TABLE GroundTruthAnnotations (
                        Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
                        AnalysisId UNIQUEIDENTIFIER NOT NULL,
                        ClassName NVARCHAR(100) NOT NULL,
                        X DECIMAL(10, 2) NOT NULL,
                        Y DECIMAL(10, 2) NOT NULL,
                        Width DECIMAL(10, 2) NOT NULL,
                        Height DECIMAL(10, 2) NOT NULL,
                        CONSTRAINT FK_GroundTruthAnnotations_Analyses_AnalysisId FOREIGN KEY (AnalysisId) REFERENCES Analyses(Id) ON DELETE CASCADE
                    );
                    CREATE INDEX IX_GroundTruthAnnotations_AnalysisId ON GroundTruthAnnotations (AnalysisId);
                END
                IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'AnalysisRuns')
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('AnalysisRuns') AND name = 'ResultImagePath')
                        ALTER TABLE AnalysisRuns ADD ResultImagePath NVARCHAR(500) NULL;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('AnalysisRuns') AND name = 'IsMockResult')
                        ALTER TABLE AnalysisRuns ADD IsMockResult BIT NOT NULL DEFAULT 0;
                    IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('AnalysisRuns') AND name = 'Warning')
                        ALTER TABLE AnalysisRuns ADD Warning NVARCHAR(1000) NULL;
                END
                IF EXISTS (SELECT 1 FROM sys.tables WHERE name = 'AIModels')
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM AIModels WHERE ModelKey = 'yolov8m')
                    BEGIN
                        INSERT INTO AIModels (Id, ModelKey, Name, Version, Framework, Description, IsActive, IsAvailable, CreatedAt)
                        VALUES (NEWID(), 'yolov8m', 'YOLOv8m Baseline Pediatric Wrist Fracture Detector', '1.0.0', 'Ultralytics', 'YOLOv8m trained on pediatric wrist fracture dataset (640x640, balanced accuracy & speed)', 1, 1, SYSUTCDATETIME());
                    END
                    ELSE
                    BEGIN
                        UPDATE AIModels 
                        SET Name = 'YOLOv8m Baseline Pediatric Wrist Fracture Detector', Version = '1.0.0', Framework = 'Ultralytics', IsActive = 1, IsAvailable = 1, Description = 'YOLOv8m trained on pediatric wrist fracture dataset (640x640, balanced accuracy & speed)'
                        WHERE ModelKey = 'yolov8m';
                    END

                    IF NOT EXISTS (SELECT 1 FROM AIModels WHERE ModelKey = 'yolov8s')
                    BEGIN
                        INSERT INTO AIModels (Id, ModelKey, Name, Version, Framework, Description, IsActive, IsAvailable, CreatedAt)
                        VALUES (NEWID(), 'yolov8s', 'YOLOv8s Lightweight Wrist Fracture Detector', '1.0.0', 'Ultralytics', 'YOLOv8s lightweight object detector trained on pediatric wrist fracture X-ray dataset (fast inference, 640x640)', 1, 1, SYSUTCDATETIME());
                    END
                    ELSE
                    BEGIN
                        UPDATE AIModels 
                        SET Name = 'YOLOv8s Lightweight Wrist Fracture Detector', Version = '1.0.0', Framework = 'Ultralytics', IsActive = 1, IsAvailable = 1, Description = 'YOLOv8s lightweight object detector trained on pediatric wrist fracture X-ray dataset (fast inference, 640x640)'
                        WHERE ModelKey = 'yolov8s';
                    END

                    IF NOT EXISTS (SELECT 1 FROM AIModels WHERE ModelKey = 'faster-rcnn')
                    BEGIN
                        INSERT INTO AIModels (Id, ModelKey, Name, Version, Framework, Description, IsActive, IsAvailable, CreatedAt)
                        VALUES (NEWID(), 'faster-rcnn', 'Faster R-CNN ResNet50-FPN Fracture Detector', '1.0.0', 'Torchvision', 'Two-stage Faster R-CNN (ResNet50-FPN) trained on pediatric wrist fracture X-ray dataset', 1, 1, SYSUTCDATETIME());
                    END
                    ELSE
                    BEGIN
                        UPDATE AIModels 
                        SET Name = 'Faster R-CNN ResNet50-FPN Fracture Detector', Version = '1.0.0', Framework = 'Torchvision', IsActive = 1, IsAvailable = 1, Description = 'Two-stage Faster R-CNN (ResNet50-FPN) trained on pediatric wrist fracture X-ray dataset'
                        WHERE ModelKey = 'faster-rcnn';
                    END

                    -- Deactivate legacy/phantom models that have no weights in AIService
                    UPDATE AIModels SET IsActive = 0, IsAvailable = 0 WHERE ModelKey IN ('yolov11', 'yolov26');
                    DELETE FROM AnalysisRuns WHERE AIModelId IN (SELECT Id FROM AIModels WHERE ModelKey IN ('mock-wrist-yolo-v8', 'mock-carpal-det-v2', 'unloaded-faster-rcnn', 'mock-bone-fracture-v1'));
                    DELETE FROM AIModels WHERE ModelKey IN ('mock-wrist-yolo-v8', 'mock-carpal-det-v2', 'unloaded-faster-rcnn', 'mock-bone-fracture-v1');
                    DELETE FROM Analyses WHERE Id NOT IN (SELECT DISTINCT AnalysisId FROM AnalysisRuns);
                END";
            dbContext.Database.ExecuteSqlRaw(schemaFixSql);
        }
    }
    catch (Exception ex)
    {
        app.Logger.LogWarning(ex, "Could not ensure database creation on startup: {Message}", ex.Message);
    }
}

app.UseHttpsRedirection();

app.UseCors("AllowAll");

app.UseAuthorization();

app.MapControllers();

app.Run();

public partial class Program { }

