FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY global.json ./
COPY Chargereen.Api/*.csproj Chargereen.Api/packages.lock.json Chargereen.Api/
RUN dotnet restore Chargereen.Api --locked-mode
COPY Chargereen.Api/ Chargereen.Api/
RUN dotnet publish Chargereen.Api -c Release --no-restore -o /out

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /out .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Chargereen.Api.dll"]
