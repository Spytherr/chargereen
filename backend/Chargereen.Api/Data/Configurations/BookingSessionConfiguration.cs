using Chargereen.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Chargereen.Api.Data.Configurations;

internal sealed class BookingSessionConfiguration : IEntityTypeConfiguration<BookingSession>
{
    public void Configure(EntityTypeBuilder<BookingSession> session)
    {
        session.ToTable("booking_sessions");
        session.Property(s => s.Id).HasColumnName("id");
        session.Property(s => s.TokenHash).HasColumnName("token_hash");
        session.Property(s => s.CreatedAt).HasColumnName("created_at");
        session.HasIndex(s => s.TokenHash).IsUnique();
    }
}
