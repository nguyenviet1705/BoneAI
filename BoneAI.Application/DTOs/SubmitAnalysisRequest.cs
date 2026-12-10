using BoneAI.Domain.Enums;

namespace BoneAI.Application.DTOs;

public class SubmitAnalysisRequest
{
    public Guid XRayImageId { get; set; }
    
    /// <summary>
    /// Analysis mode: SingleModel (0), MultiModel (1), or CompareAll (2).
    /// If null, automatically inferred based on provided model IDs.
    /// </summary>
    public AnalysisMode? Mode { get; set; }
    
    /// <summary>
    /// Legacy SingleModel parameter (for backward compatibility with Phase 3).
    /// </summary>
    public Guid? AIModelId { get; set; }

    /// <summary>
    /// List of explicitly selected model IDs for SingleModel or MultiModel.
    /// </summary>
    public List<Guid>? SelectedModelIds { get; set; }

    /// <summary>
    /// Optional idempotency key for preventing duplicate submissions.
    /// </summary>
    public string? IdempotencyKey { get; set; }

    /// <summary>
    /// Optional filename of the uploaded ground truth label file (e.g. image01.txt).
    /// </summary>
    public string? GroundTruthFileName { get; set; }

    /// <summary>
    /// Optional list of ground truth bounding boxes (in pixel coordinates) for model evaluation.
    /// </summary>
    public List<GroundTruthInputDto>? GroundTruthAnnotations { get; set; }
}

public class GroundTruthInputDto
{
    public string ClassName { get; set; } = "fracture";
    public decimal X { get; set; }
    public decimal Y { get; set; }
    public decimal Width { get; set; }
    public decimal Height { get; set; }
}
