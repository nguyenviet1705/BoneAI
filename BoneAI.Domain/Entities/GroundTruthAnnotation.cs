namespace BoneAI.Domain.Entities;

public class GroundTruthAnnotation
{
    public Guid Id { get; set; }
    public Guid AnalysisId { get; set; }
    public string ClassName { get; set; } = "fracture";
    public decimal X { get; set; }
    public decimal Y { get; set; }
    public decimal Width { get; set; }
    public decimal Height { get; set; }

    public Analysis? Analysis { get; set; }
}
