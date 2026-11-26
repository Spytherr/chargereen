using Microsoft.EntityFrameworkCore;

namespace Chargereen.Api.Data;

internal static class DataExtensions
{
    public static void AddChargereenData(this IServiceCollection services, IConfiguration configuration) =>
        services.AddDbContext<ChargereenContext>(options => options.UseNpgsql(
            configuration.GetConnectionString("Chargereen")
            ?? throw new InvalidOperationException("ConnectionStrings:Chargereen is required for database access.")));
}
