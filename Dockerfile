# Stage 1: Build React frontend
FROM node:22-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Build ASP.NET Core backend
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS backend-build
WORKDIR /app/backend
COPY backend/ExamShield.sln ./
COPY backend/src/ExamShield.Core/ExamShield.Core.csproj src/ExamShield.Core/
COPY backend/src/ExamShield.Infrastructure/ExamShield.Infrastructure.csproj src/ExamShield.Infrastructure/
COPY backend/src/ExamShield.Api/ExamShield.Api.csproj src/ExamShield.Api/
COPY backend/tests/ExamShield.Tests/ExamShield.Tests.csproj tests/ExamShield.Tests/
RUN dotnet restore src/ExamShield.Api/ExamShield.Api.csproj

COPY backend/ ./
COPY --from=frontend-build /app/frontend/dist src/ExamShield.Api/wwwroot
RUN dotnet publish src/ExamShield.Api/ExamShield.Api.csproj -c Release -o /app/publish --no-restore

# Stage 3: Runtime
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
RUN useradd -m -u 10001 examshield
USER examshield

COPY --from=backend-build /app/publish ./
ENV ASPNETCORE_URLS=http://+:8080
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080

ENTRYPOINT ["dotnet", "ExamShield.Api.dll"]
