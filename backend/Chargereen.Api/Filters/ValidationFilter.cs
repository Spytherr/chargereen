using FluentValidation;

namespace Chargereen.Api.Filters;

public sealed class ValidationFilter<T>(IValidator<T> validator) : IEndpointFilter where T : class
{
    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var request = context.Arguments.OfType<T>().Single();
        var validation = await validator.ValidateAsync(request, context.HttpContext.RequestAborted);
        if (validation.IsValid)
            return await next(context);

        return TypedResults.ValidationProblem(validation.ToDictionary(),
            extensions: new Dictionary<string, object?> { ["code"] = "validation_error" });
    }
}
