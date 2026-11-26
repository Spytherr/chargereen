using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Chargereen.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class InitialReservations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:PostgresExtension:btree_gist", ",,");

            migrationBuilder.CreateTable(
                name: "booking_sessions",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    token_hash = table.Column<string>(type: "text", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_booking_sessions", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "chargers",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    name = table.Column<string>(type: "text", nullable: false),
                    location = table.Column<string>(type: "text", nullable: false),
                    power_kw = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_chargers", x => x.id);
                    table.CheckConstraint("positive_charger_power", "power_kw > 0");
                });

            migrationBuilder.CreateTable(
                name: "reservations",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    charger_id = table.Column<Guid>(type: "uuid", nullable: false),
                    session_id = table.Column<Guid>(type: "uuid", nullable: false),
                    start_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    end_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    cancelled_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_reservations", x => x.id);
                    table.CheckConstraint("valid_reservation_duration", "end_at - start_at BETWEEN interval '1 hour' AND interval '6 hours' AND mod(extract(epoch FROM end_at - start_at), 3600) = 0");
                    table.ForeignKey(
                        name: "FK_reservations_booking_sessions_session_id",
                        column: x => x.session_id,
                        principalTable: "booking_sessions",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_reservations_chargers_charger_id",
                        column: x => x.charger_id,
                        principalTable: "chargers",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.Sql("""
                ALTER TABLE reservations
                ADD CONSTRAINT no_overlapping_reservations
                EXCLUDE USING gist (
                    charger_id WITH =,
                    tstzrange(start_at, end_at, '[)') WITH &&
                ) WHERE (cancelled_at IS NULL);
                """);

            migrationBuilder.InsertData(
                table: "chargers",
                columns: new[] { "id", "location", "name", "power_kw" },
                values: new object[,]
                {
                    { new Guid("00000000-0000-4000-8000-000000000001"), "London", "London Central", 150 },
                    { new Guid("00000000-0000-4000-8000-000000000002"), "Manchester", "Manchester Hub", 50 },
                    { new Guid("00000000-0000-4000-8000-000000000003"), "Birmingham", "Birmingham Station", 22 }
                });

            migrationBuilder.CreateIndex(
                name: "IX_booking_sessions_token_hash",
                table: "booking_sessions",
                column: "token_hash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_reservations_charger_id",
                table: "reservations",
                column: "charger_id");

            migrationBuilder.CreateIndex(
                name: "IX_reservations_session_id_start_at",
                table: "reservations",
                columns: new[] { "session_id", "start_at" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "reservations");

            migrationBuilder.DropTable(
                name: "booking_sessions");

            migrationBuilder.DropTable(
                name: "chargers");
        }
    }
}
