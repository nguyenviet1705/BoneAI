using BoneAI.Application.DTOs;
using BoneAI.Application.Interfaces;
using BoneAI.Domain.Entities;
using BoneAI.Domain.Enums;
using BoneAI.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace BoneAI.Infrastructure.Repositories;

public class AIModelRepository : IAIModelRepository
{
    private readonly BoneAIDbContext _context;

    public AIModelRepository(BoneAIDbContext context)
    {
        _context = context;
    }

    public async Task<AIModel?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await _context.AIModels
            .FirstOrDefaultAsync(m => m.Id == id, cancellationToken);
    }

    public async Task<AIModel?> GetByModelKeyAndVersionAsync(string modelKey, string version, CancellationToken cancellationToken = default)
    {
        return await _context.AIModels
            .FirstOrDefaultAsync(m => m.ModelKey == modelKey && m.Version == version, cancellationToken);
    }

    public async Task<IReadOnlyList<AIModel>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        return await _context.AIModels
            .AsNoTracking()
            .OrderBy(m => m.Name)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<AIModel>> GetActiveModelsAsync(CancellationToken cancellationToken = default)
    {
        return await _context.AIModels
            .AsNoTracking()
            .Where(m => m.IsActive)
            .OrderBy(m => m.Name)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<AIModel>> GetActiveAndAvailableModelsAsync(CancellationToken cancellationToken = default)
    {
        return await _context.AIModels
            .AsNoTracking()
            .Where(m => m.IsActive && m.IsAvailable)
            .OrderBy(m => m.Name)
            .ToListAsync(cancellationToken);
    }

    public async Task<Dictionary<Guid, ModelUsageStatsDto>> GetUsageStatsByModelIdsAsync(
        IEnumerable<Guid> modelIds,
        CancellationToken cancellationToken = default)
    {
        var idList = modelIds.Distinct().ToList();
        var result = idList.ToDictionary(id => id, _ => new ModelUsageStatsDto());
        if (idList.Count == 0)
        {
            return result;
        }

        var runsData = await _context.AnalysisRuns
            .AsNoTracking()
            .Where(r => idList.Contains(r.AIModelId) && r.Analysis != null && !r.Analysis.IsDeleted)
            .Select(r => new
            {
                r.AIModelId,
                r.Status,
                r.ProcessingTimeMs,
                r.CompletedAt,
                r.StartedAt,
                Detections = r.Detections.Select(d => d.Confidence).ToList()
            })
            .ToListAsync(cancellationToken);

        foreach (var group in runsData.GroupBy(r => r.AIModelId))
        {
            var runs = group.ToList();
            var completed = runs.Where(r => r.Status == AnalysisRunStatus.Completed).ToList();
            var failed = runs.Count(r => r.Status == AnalysisRunStatus.Failed);
            var latencies = completed
                .Where(r => r.ProcessingTimeMs.HasValue)
                .Select(r => r.ProcessingTimeMs!.Value)
                .ToList();
            var confidences = completed
                .SelectMany(r => r.Detections)
                .Select(c => c > 1m ? (double)c / 100.0 : (double)c)
                .ToList();
            var positiveRuns = completed.Count(r => r.Detections.Count > 0);
            var lastUsed = runs
                .Select(r => r.CompletedAt ?? r.StartedAt)
                .Where(d => d.HasValue)
                .OrderByDescending(d => d)
                .FirstOrDefault();

            result[group.Key] = new ModelUsageStatsDto
            {
                TotalRuns = runs.Count,
                CompletedRuns = completed.Count,
                FailedRuns = failed,
                AvgLatencyMs = latencies.Count > 0 ? Math.Round(latencies.Average(), 1) : null,
                MinLatencyMs = latencies.Count > 0 ? latencies.Min() : null,
                MaxLatencyMs = latencies.Count > 0 ? latencies.Max() : null,
                AvgConfidencePercent = confidences.Count > 0 ? Math.Round(confidences.Average() * 100.0, 1) : null,
                TotalDetections = confidences.Count,
                PositiveRunRatePercent = completed.Count > 0
                    ? Math.Round((double)positiveRuns / completed.Count * 100.0, 1)
                    : null,
                LastUsedAt = lastUsed
            };
        }

        return result;
    }

    public async Task AddAsync(AIModel model, CancellationToken cancellationToken = default)
    {
        await _context.AIModels.AddAsync(model, cancellationToken);
    }

    public async Task SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        await _context.SaveChangesAsync(cancellationToken);
    }
}
