using BoneAI.Domain.Enums;
using BoneAI.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BoneAI.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Produces("application/json")]
public class AnalyticsController : ControllerBase
{
    private readonly BoneAIDbContext _db;

    public AnalyticsController(BoneAIDbContext db)
    {
        _db = db;
    }

    /// <summary>
    /// Returns aggregated dashboard KPIs, daily trends, per-model performance, and confidence distribution.
    /// </summary>
    [HttpGet("overview")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetOverview([FromQuery] string range = "7d", CancellationToken cancellationToken = default)
    {
        var nowUtc = DateTime.UtcNow;
        var daysBack = range.ToLowerInvariant() switch
        {
            "30d" => 30,
            "90d" => 90,
            "all" => 0,
            _ => 7
        };

        DateTime? startDate = daysBack > 0 ? nowUtc.Date.AddDays(-(daysBack - 1)) : null;
        DateTime? prevStartDate = daysBack > 0 ? startDate!.Value.AddDays(-daysBack) : null;

        var totalImages = await _db.XRayImages.AsNoTracking().CountAsync(cancellationToken);

        var analysesBase = _db.Analyses.AsNoTracking();
        var filteredAnalyses = startDate.HasValue
            ? analysesBase.Where(a => a.CreatedAt >= startDate.Value)
            : analysesBase;

        var analysesProjection = await filteredAnalyses
            .Select(a => new
            {
                a.Id,
                a.XRayImageId,
                FileName = a.XRayImage != null ? a.XRayImage.FileName : string.Empty,
                a.Status,
                a.Mode,
                a.HasGroundTruth,
                a.CreatedAt,
                ModelKeys = a.AnalysisRuns.Where(r => r.AIModel != null).Select(r => r.AIModel!.ModelKey).ToList(),
                DetectionCount = a.AnalysisRuns.SelectMany(r => r.Detections).Count(),
                CompletedRuns = a.AnalysisRuns.Count(r => r.Status == AnalysisRunStatus.Completed),
                TotalRuns = a.AnalysisRuns.Count
            })
            .OrderByDescending(a => a.CreatedAt)
            .ToListAsync(cancellationToken);

        var totalAnalyses = analysesProjection.Count;
        var completedAnalyses = analysesProjection.Count(a => a.Status == AnalysisStatus.Completed);
        var failedAnalyses = analysesProjection.Count(a => a.Status == AnalysisStatus.Failed);
        var positiveAnalyses = analysesProjection.Count(a => a.DetectionCount > 0);
        var positiveRatePercent = completedAnalyses > 0
            ? Math.Round((double)positiveAnalyses / completedAnalyses * 100.0, 1)
            : 0.0;
        var completionRatePercent = totalAnalyses > 0
            ? Math.Round((double)completedAnalyses / totalAnalyses * 100.0, 1)
            : 0.0;

        // Trend delta vs previous period
        double? analysesDeltaPercent = null;
        if (prevStartDate.HasValue && startDate.HasValue)
        {
            var prevCount = await analysesBase
                .CountAsync(a => a.CreatedAt >= prevStartDate.Value && a.CreatedAt < startDate.Value, cancellationToken);
            if (prevCount > 0)
            {
                analysesDeltaPercent = Math.Round(((double)(totalAnalyses - prevCount) / prevCount) * 100.0, 1);
            }
            else if (totalAnalyses > 0)
            {
                analysesDeltaPercent = 100.0;
            }
            else
            {
                analysesDeltaPercent = 0.0;
            }
        }

        // Runs & Detections in range
        var runsQuery = _db.AnalysisRuns.AsNoTracking()
            .Where(r => r.Analysis != null && !r.Analysis.IsDeleted);
        if (startDate.HasValue)
        {
            runsQuery = runsQuery.Where(r => r.Analysis!.CreatedAt >= startDate.Value);
        }

        var runsData = await runsQuery
            .Select(r => new
            {
                r.AIModelId,
                r.Status,
                r.ProcessingTimeMs,
                Detections = r.Detections.Select(d => d.Confidence).ToList()
            })
            .ToListAsync(cancellationToken);

        var allConfidences = runsData
            .Where(r => r.Status == AnalysisRunStatus.Completed)
            .SelectMany(r => r.Detections)
            .Select(c => c > 1m ? (double)c / 100.0 : (double)c)
            .ToList();

        var avgConfidencePercent = allConfidences.Count > 0
            ? Math.Round(allConfidences.Average() * 100.0, 1)
            : 0.0;

        var completedLatencies = runsData
            .Where(r => r.Status == AnalysisRunStatus.Completed && r.ProcessingTimeMs.HasValue)
            .Select(r => r.ProcessingTimeMs!.Value)
            .ToList();

        var avgLatencyMs = completedLatencies.Count > 0
            ? Math.Round(completedLatencies.Average(), 1)
            : 0.0;

        // Confidence distribution histogram (4 bands)
        var confidenceDistribution = new[]
        {
            new { band = "15–40%", label = "Thấp (cần kiểm tra)", count = allConfidences.Count(c => c < 0.40), color = "#f59e0b" },
            new { band = "40–60%", label = "Trung bình", count = allConfidences.Count(c => c >= 0.40 && c < 0.60), color = "#3b82f6" },
            new { band = "60–80%", label = "Khá cao", count = allConfidences.Count(c => c >= 0.60 && c < 0.80), color = "#6366f1" },
            new { band = "80–100%", label = "Rất cao", count = allConfidences.Count(c => c >= 0.80), color = "#10b981" },
        };

        // Daily trend series
        var chartDays = daysBack > 0 ? Math.Min(daysBack, 30) : 14;
        var trendStart = nowUtc.Date.AddDays(-(chartDays - 1));
        var dailyTrend = new List<object>();

        for (int i = 0; i < chartDays; i++)
        {
            var day = trendStart.AddDays(i);
            var dayItems = analysesProjection.Where(a => a.CreatedAt.Date == day).ToList();
            var pos = dayItems.Count(a => a.DetectionCount > 0);
            var fail = dayItems.Count(a => a.Status == AnalysisStatus.Failed);
            var neg = Math.Max(0, dayItems.Count - pos - fail);

            dailyTrend.Add(new
            {
                date = day.ToString("yyyy-MM-dd"),
                label = day.ToString("dd/MM"),
                total = dayItems.Count,
                positive = pos,
                negative = neg,
                failed = fail
            });
        }

        // Model performance breakdown
        var models = await _db.AIModels.AsNoTracking()
            .Where(m => m.IsActive || m.AnalysisRuns.Any())
            .OrderBy(m => m.ModelKey)
            .ToListAsync(cancellationToken);

        var modelPerformance = models.Select(m =>
        {
            var mRuns = runsData.Where(r => r.AIModelId == m.Id).ToList();
            var mCompleted = mRuns.Where(r => r.Status == AnalysisRunStatus.Completed).ToList();
            var mFailed = mRuns.Count(r => r.Status == AnalysisRunStatus.Failed);
            var mConfs = mCompleted.SelectMany(r => r.Detections)
                .Select(c => c > 1m ? (double)c / 100.0 : (double)c)
                .ToList();
            var mLatencies = mCompleted
                .Where(r => r.ProcessingTimeMs.HasValue)
                .Select(r => r.ProcessingTimeMs!.Value)
                .ToList();
            var mPosRuns = mCompleted.Count(r => r.Detections.Count > 0);

            return new
            {
                modelId = m.Id,
                modelKey = m.ModelKey,
                modelName = m.Name,
                framework = m.Framework,
                version = m.Version,
                isActive = m.IsActive,
                isAvailable = m.IsAvailable,
                totalRuns = mRuns.Count,
                completedRuns = mCompleted.Count,
                failedRuns = mFailed,
                avgLatencyMs = mLatencies.Count > 0 ? Math.Round(mLatencies.Average(), 1) : 0.0,
                avgConfidencePercent = mConfs.Count > 0 ? Math.Round(mConfs.Average() * 100.0, 1) : 0.0,
                totalDetections = mConfs.Count,
                positiveRunRatePercent = mCompleted.Count > 0
                    ? Math.Round((double)mPosRuns / mCompleted.Count * 100.0, 1)
                    : 0.0
            };
        }).ToList();

        var recentAnalyses = analysesProjection.Take(5).Select(a => new
        {
            analysisId = a.Id,
            imageId = a.XRayImageId,
            fileName = a.FileName,
            status = a.Status.ToString(),
            mode = a.Mode.ToString(),
            hasGroundTruth = a.HasGroundTruth,
            modelKeys = a.ModelKeys,
            detectionCount = a.DetectionCount,
            completedRuns = a.CompletedRuns,
            totalRuns = a.TotalRuns,
            createdAt = a.CreatedAt
        }).ToList();

        return Ok(new
        {
            range,
            generatedAt = nowUtc,
            summary = new
            {
                totalImages,
                totalAnalyses,
                completedAnalyses,
                failedAnalyses,
                positiveAnalyses,
                positiveRatePercent,
                completionRatePercent,
                avgConfidencePercent,
                avgLatencyMs,
                analysesDeltaPercent,
                activeModelsCount = models.Count(m => m.IsActive && m.IsAvailable),
                totalModelsCount = models.Count(m => m.IsActive)
            },
            dailyTrend,
            modelPerformance,
            confidenceDistribution,
            recentAnalyses
        });
    }
}
