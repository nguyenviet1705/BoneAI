using BoneAI.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BoneAI.Infrastructure.Persistence.Configurations;

public class GroundTruthAnnotationConfiguration : IEntityTypeConfiguration<GroundTruthAnnotation>
{
    public void Configure(EntityTypeBuilder<GroundTruthAnnotation> builder)
    {
        builder.ToTable("GroundTruthAnnotations");

        builder.HasKey(g => g.Id);

        builder.Property(g => g.AnalysisId)
            .IsRequired();

        builder.Property(g => g.ClassName)
            .IsRequired()
            .HasMaxLength(100);

        builder.Property(g => g.X).HasPrecision(10, 2);
        builder.Property(g => g.Y).HasPrecision(10, 2);
        builder.Property(g => g.Width).HasPrecision(10, 2);
        builder.Property(g => g.Height).HasPrecision(10, 2);

        builder.HasIndex(g => g.AnalysisId);
    }
}
