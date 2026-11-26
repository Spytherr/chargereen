using Chargereen.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Chargereen.Api.Data;

internal sealed class ChargereenContext(DbContextOptions<ChargereenContext> options) : DbContext(options)
{
    public DbSet<Charger> Chargers => Set<Charger>();
    public DbSet<BookingSession> BookingSessions => Set<BookingSession>();
    public DbSet<Reservation> Reservations => Set<Reservation>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasPostgresExtension("btree_gist");
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ChargereenContext).Assembly);
    }
}
