using Chargereen.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Chargereen.Api.Data.Configurations;

internal sealed class ChargerConfiguration : IEntityTypeConfiguration<Charger>
{
    public void Configure(EntityTypeBuilder<Charger> charger)
    {
        charger.ToTable("chargers", table => table.HasCheckConstraint("positive_charger_power", "power_kw > 0"));
        charger.Property(c => c.Id).HasColumnName("id");
        charger.Property(c => c.Name).HasColumnName("name");
        charger.Property(c => c.Location).HasColumnName("location");
        charger.Property(c => c.PowerKw).HasColumnName("power_kw");

        charger.HasData(
            new Charger { Id = Guid.Parse("00000000-0000-4000-8000-000000000001"), Name = "London Central", Location = "London", PowerKw = 150 },
            new Charger { Id = Guid.Parse("00000000-0000-4000-8000-000000000002"), Name = "Manchester Hub", Location = "Manchester", PowerKw = 50 },
            new Charger { Id = Guid.Parse("00000000-0000-4000-8000-000000000003"), Name = "Birmingham Station", Location = "Birmingham", PowerKw = 22 });
    }
}
