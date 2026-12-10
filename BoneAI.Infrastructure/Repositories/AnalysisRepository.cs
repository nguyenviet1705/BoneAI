using BoneAI.Application.DTOs;
using BoneAI.Application.Interfaces;
using BoneAI.Domain.Entities;
using BoneAI.Domain.Enums;
using BoneAI.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace BoneAI.Infrastructure.Repositories;

public class AnalysisRepository : IAnalysisRepository
{
    private readonly BoneAIDbContext _context;

    public AnalysisRepository(BoneAIDbContext context)
    {
        _context = context;
    }

    public async Task<Analysis?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await _context.Analyses
            .Include(a => a.XRayImage)
            .Include(a => a.GroundTruthAnnotations)
            .Include(a => a.AnalysisRuns)
                .ThenInclude(r => r.AIModel)
            .Include(a => a.AnalysisRuns)
                .ThenInclude(r => r.Detections)
            .FirstOrDefaultAsync(a => a.Id == id, cancellationToken);
    }

    public async Task<Analysis?> GetByIdempotencyKeyAsync(string idempotencyKey, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(idempotencyKey))
        {
            return null;
        }

        return await _context.Analyses
            .Include(a => a.AnalysisRuns)
                .ThenInclude(r => r.AIModel)
            .FirstOrDefaultAsync(a => a.IdempotencyKey == idempotencyKey, cancellationToken);
    }

    public async Task AddAsync(Analysis analysis, CancellationToken cancellationToken = default)
    {
        await _context.Analyses.AddAsync(analysis, cancellationToken);
    }

    public async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        return await _context.SaveChangesAsync(cancellationToken);
    }

    public Task<(IReadOnlyList<AnalysisHistoryItemDto> Items, int TotalCount)> GetPagedHistoryAsync(
        int page,
        int pageSize,
        AnalysisStatus? status,
        Guid? modelId,
        string sortBy,
        string sortOrder,
        CancellationToken cancellationToken = default)
    {
        return GetPagedHistoryFilteredAsync(
            page,
            pageSize,
            status,
            modelId,
            sortBy,
            sortOrder,
            search: null,
            mode: null,
            detectionOutcome: null,
            hasGroundTruth: null,
            dateFrom: null,
            dateTo: null,
            cancellationToken);
    }

    public async Task<(IReadOnlyList<AnalysisHistoryItemDto> Items, int TotalCount)> GetPagedHistoryFilteredAsync(
        int page,
        int pageSize,
        AnalysisStatus? status,
        Guid? modelId,
        string sortBy,
        string sortOrder,
        string? search,
        AnalysisMode? mode,
        string? detectionOutcome,
        bool? hasGroundTruth,
        DateTime? dateFrom,
        DateTime? dateTo,
        CancellationToken cancellationToken = default)
    {
        var query = _context.Analyses.AsNoTracking();

        if (status.HasValue)
        {
            query = query.Where(a => a.Status == status.Value);
        }

        if (modelId.HasValue)
        {
            query = query.Where(a => a.AnalysisRuns.Any(r => r.AIModelId == modelId.Value));
        }

        if (mode.HasValue)
        {
            query = query.Where(a => a.Mode == mode.Value);
        }

        if (hasGroundTruth.HasValue)
        {
            query = query.Where(a => a.HasGroundTruth == hasGroundTruth.Value);
        }

        if (dateFrom.HasValue)
        {
            query = query.Where(a => a.CreatedAt >= dateFrom.Value);
        }

        if (dateTo.HasValue)
        {
            query = query.Where(a => a.CreatedAt <= dateTo.Value);
        }

        if (!string.IsNullOrWhiteSpace(detectionOutcome))
        {
            var outcome = detectionOutcome.Trim().ToLowerInvariant();
            if (outcome == "positive")
            {
                query = query.Where(a => a.AnalysisRuns.Any(r => r.Detections.Any()));
            }
            else if (outcome == "negative")
            {
                query = query.Where(a => a.Status == AnalysisStatus.Completed && !a.AnalysisRuns.Any(r => r.Detections.Any()));
            }
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(a =>
                (a.XRayImage != null && a.XRayImage.FileName.ToLower().Contains(term)) ||
                a.Id.ToString().ToLower().Contains(term) ||
                a.XRayImageId.ToString().ToLower().Contains(term));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        query = (sortBy.ToLowerInvariant(), sortOrder.ToLowerInvariant()) switch
        {
            ("createdat", "asc") => query.OrderBy(a => a.CreatedAt).ThenBy(a => a.Id),
            ("createdat", "desc") => query.OrderByDescending(a => a.CreatedAt).ThenByDescending(a => a.Id),
            ("status", "asc") => query.OrderBy(a => a.Status).ThenBy(a => a.Id),
            ("status", "desc") => query.OrderByDescending(a => a.Status).ThenByDescending(a => a.Id),
            _ => query.OrderByDescending(a => a.CreatedAt).ThenByDescending(a => a.Id)
        };

        var rawItems = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new
            {
                AnalysisId = a.Id,
                ImageId = a.XRayImageId,
                FileName = a.XRayImage != null ? a.XRayImage.FileName : string.Empty,
                OriginalImageUrl = $"/api/images/{a.XRayImageId}/file",
                Mode = a.Mode.ToString(),
                Status = a.Status.ToString(),
                ModelCount = a.AnalysisRuns.Count,
                CompletedModelCount = a.AnalysisRuns.Count(r => r.Status == AnalysisRunStatus.Completed),
                FailedModelCount = a.AnalysisRuns.Count(r => r.Status == AnalysisRunStatus.Failed),
                ModelKeys = a.AnalysisRuns
                    .Where(r => r.AIModel != null)
                    .Select(r => r.AIModel!.ModelKey)
                    .ToList(),
                Confidences = a.AnalysisRuns.SelectMany(r => r.Detections).Select(d => d.Confidence).ToList(),
                TotalProcessingTimeMs = a.AnalysisRuns.Sum(r => r.ProcessingTimeMs),
                HasGroundTruth = a.HasGroundTruth,
                CreatedAt = a.CreatedAt,
                CompletedAt = a.AnalysisRuns.Max(r => (DateTime?)r.CompletedAt)
            })
            .ToListAsync(cancellationToken);

        var items = rawItems.Select(a => new AnalysisHistoryItemDto
        {
            AnalysisId = a.AnalysisId,
            ImageId = a.ImageId,
            FileName = a.FileName,
            OriginalImageUrl = a.OriginalImageUrl,
            Mode = a.Mode,
            Status = a.Status,
            ModelCount = a.ModelCount,
            CompletedModelCount = a.CompletedModelCount,
            FailedModelCount = a.FailedModelCount,
            ModelKeys = a.ModelKeys,
            TotalDetections = a.Confidences.Count,
            MaxConfidence = a.Confidences.Count > 0 ? a.Confidences.Max() : null,
            TotalProcessingTimeMs = a.TotalProcessingTimeMs,
            HasGroundTruth = a.HasGroundTruth,
            CreatedAt = a.CreatedAt,
            CompletedAt = a.CompletedAt
        }).ToList();

        return (items, totalCount);
    }

    public async Task<Analysis?> GetByIdForDeletionAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await _context.Analyses
            .Include(a => a.AnalysisRuns)
            .FirstOrDefaultAsync(a => a.Id == id, cancellationToken);
    }
}
