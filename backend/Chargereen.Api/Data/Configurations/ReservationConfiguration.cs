using Chargereen.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Chargereen.Api.Data.Configurations;

internal sealed class ReservationConfiguration : IEntityTypeConfiguration<Reservation>
{
    public void Configure(EntityTypeBuilder<Reservation> reservation)
    {
        reservation.ToTable("reservations", table => table.HasCheckConstraint("valid_reservation_duration",
            "end_at - start_at BETWEEN interval '1 hour' AND interval '6 hours' " +
            "AND mod(extract(epoch FROM end_at - start_at), 3600) = 0"));
        reservation.Property(r => r.Id).HasColumnName("id");
        reservation.Property(r => r.ChargerId).HasColumnName("charger_id");
        reservation.Property(r => r.SessionId).HasColumnName("session_id");
        reservation.Property(r => r.StartAt).HasColumnName("start_at");
        reservation.Property(r => r.EndAt).HasColumnName("end_at");
        reservation.Property(r => r.CreatedAt).HasColumnName("created_at");
        reservation.Property(r => r.CancelledAt).HasColumnName("cancelled_at");

        reservation.HasOne<BookingSession>().WithMany().HasForeignKey(r => r.SessionId).OnDelete(DeleteBehavior.Restrict);
        reservation.HasOne<Charger>().WithMany().HasForeignKey(r => r.ChargerId).OnDelete(DeleteBehavior.Restrict);
        reservation.HasIndex(r => new { r.SessionId, r.StartAt });
    }
}
