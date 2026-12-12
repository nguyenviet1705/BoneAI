using System.Text.Json;

namespace BoneAI.Application.DTOs;

public class AIServiceModelDto
{
    public string ModelKey { get; set; } = string.Empty;
    public string ModelName { get; set; } = string.Empty;
    public string Version { get; set; } = string.Empty;
    public string Framework { get; set; } = string.Empty;
    public string? ArtifactPath { get; set; }
    public string? AdapterId { get; set; }
    public bool IsActive { get; set; }
    public string Status { get; set; } = string.Empty;
    public List<string> SupportedInputFormats { get; set; } = new();
    public string? Description { get; set; }
    public Dictionary<string, string>? ClassMapping { get; set; }
    public Dictionary<string, JsonElement>? Metadata { get; set; }
    public string? ErrorMessage { get; set; }
}

public class AIServiceModelSyncResultDto
{
    public int DiscoveredCount { get; set; }
    public int LoadedCount { get; set; }
    public int FailedCount { get; set; }
    public List<AIServiceModelDto> Models { get; set; } = new();
}

public class AIModelResponse
{
    public Guid Id { get; set; }
    public string ModelKey { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Version { get; set; } = string.Empty;
    public string Framework { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool IsActive { get; set; }
    public bool IsAvailable { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class AIModelStatusResponse
{
    public Guid Id { get; set; }
    public string ModelKey { get; set; } = string.Empty;
    public string Version { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public bool IsAvailable { get; set; }
    public string? AiServiceStatus { get; set; }
    public string? AiServiceErrorMessage { get; set; }
    public DateTime CheckedAt { get; set; }
}

public class SyncModelsResponse
{
    public int DiscoveredInAiService { get; set; }
    public int CreatedInDatabase { get; set; }
    public int UpdatedInDatabase { get; set; }
    public int UnchangedInDatabase { get; set; }
    public IReadOnlyList<AIModelResponse> Models { get; set; } = Array.Empty<AIModelResponse>();
}

public class UpdateModelStatusRequest
{
    public bool IsActive { get; set; }
}

public class ModelUsageStatsDto
{
    public int TotalRuns { get; set; }
    public int CompletedRuns { get; set; }
    public int FailedRuns { get; set; }
    public double? AvgLatencyMs { get; set; }
    public long? MinLatencyMs { get; set; }
    public long? MaxLatencyMs { get; set; }
    public double? AvgConfidencePercent { get; set; }
    public int TotalDetections { get; set; }
    public double? PositiveRunRatePercent { get; set; }
    public DateTime? LastUsedAt { get; set; }
}

public class AIModelDetailResponse
{
    public Guid Id { get; set; }
    public string ModelKey { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Version { get; set; } = string.Empty;
    public string Framework { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? ArtifactPath { get; set; }
    public bool IsActive { get; set; }
    public bool IsAvailable { get; set; }
    public DateTime CreatedAt { get; set; }

    public bool AiServiceReachable { get; set; }
    public string? AiServiceStatus { get; set; }
    public string? AiServiceErrorMessage { get; set; }
    public string? AdapterId { get; set; }
    public List<string> SupportedInputFormats { get; set; } = new();
    public Dictionary<string, string>? ClassMapping { get; set; }
    public Dictionary<string, JsonElement>? Metadata { get; set; }

    public ModelUsageStatsDto UsageStats { get; set; } = new();
}
