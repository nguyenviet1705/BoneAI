using BoneAI.Domain.Enums;

namespace BoneAI.Domain.Entities;

public class Analysis
{
    public Guid Id { get; set; }
    public Guid XRayImageId { get; set; }
    public AnalysisMode Mode { get; set; } = AnalysisMode.SingleModel;
    public AnalysisStatus Status { get; set; } = AnalysisStatus.Pending;
    public DateTime CreatedAt { get; set; }
    public string? IdempotencyKey { get; set; }
    public bool IsDeleted { get; set; } = false;
    public DateTime? DeletedAt { get; set; }
    public bool HasGroundTruth { get; set; } = false;
    public string? GroundTruthFileName { get; set; }

    public XRayImage? XRayImage { get; set; }
    public ICollection<AnalysisRun> AnalysisRuns { get; set; } = new List<AnalysisRun>();
    public ICollection<GroundTruthAnnotation> GroundTruthAnnotations { get; set; } = new List<GroundTruthAnnotation>();
}
