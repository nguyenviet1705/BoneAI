using BoneAI.Application.Interfaces;
using BoneAI.Infrastructure.Configuration;
using BoneAI.Infrastructure.Persistence;
using BoneAI.Infrastructure.Repositories;
using BoneAI.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace BoneAI.Infrastructure.DependencyInjection;

public static class InfrastructureServiceExtensions
{
    public static IServiceCollection AddInfrastructureServices(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Connection string 'DefaultConnection' was not found.");

        var isSqlite = connectionString.Contains("Data Source=", StringComparison.OrdinalIgnoreCase) &&
                       !connectionString.Contains("Server=", StringComparison.OrdinalIgnoreCase);

        if (isSqlite)
        {
            // Ensure parent directory for SQLite database file exists
            var dataSourcePrefix = "Data Source=";
            var idx = connectionString.IndexOf(dataSourcePrefix, StringComparison.OrdinalIgnoreCase);
            if (idx >= 0)
            {
                var pathPart = connectionString[(idx + dataSourcePrefix.Length)..].Split(';')[0].Trim();
                var dir = Path.GetDirectoryName(pathPart);
                if (!string.IsNullOrWhiteSpace(dir))
                {
                    Directory.CreateDirectory(dir);
                }
            }

            services.AddDbContext<BoneAIDbContext>(options =>
                options.UseSqlite(connectionString));
        }
        else
        {
            services.AddDbContext<BoneAIDbContext>(options =>
                options.UseSqlServer(connectionString, sqlOptions =>
                {
                    sqlOptions.MigrationsAssembly(typeof(BoneAIDbContext).Assembly.FullName);
                    sqlOptions.EnableRetryOnFailure(
                        maxRetryCount: 3,
                        maxRetryDelay: TimeSpan.FromSeconds(5),
                        errorNumbersToAdd: null);
                }));
        }

        // Configure Image Storage Options
        services.Configure<ImageStorageOptions>(configuration.GetSection(ImageStorageOptions.SectionName));

        // Configure AI Service Options
        services.Configure<AIServiceOptions>(configuration.GetSection(AIServiceOptions.SectionName));

        // Register Typed HttpClient for AI Service Client
        services.AddHttpClient<IAIServiceClient, AIServiceClient>();

        // Register Repositories and Services
        services.AddScoped<IXRayImageRepository, XRayImageRepository>();
        services.AddScoped<IAnalysisRepository, AnalysisRepository>();
        services.AddScoped<IAnalysisRunRepository, AnalysisRunRepository>();
        services.AddScoped<IAIModelRepository, AIModelRepository>();
        services.AddScoped<IImageRenderingService, ImageRenderingService>();
        services.AddSingleton<IImageStorageService, LocalImageStorageService>();
        services.AddSingleton<IImageValidator, ImageValidator>();

        // Register Durable Background Worker
        services.AddHostedService<BoneAI.Infrastructure.BackgroundServices.AnalysisBackgroundWorker>();

        return services;
    }
}
