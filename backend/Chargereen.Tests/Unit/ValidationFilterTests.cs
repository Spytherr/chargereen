using Chargereen.Api.Filters;
using FluentValidation;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Xunit;

namespace Chargereen.Tests.Unit;

public class ValidationFilterTests
{
    private sealed record Request(string Name);

    [Theory]
    [InlineData("", false)]
    [InlineData("Chargereen", true)]
    public async Task Only_valid_requests_reach_the_handler(string name, bool valid)
    {
        var validator = new InlineValidator<Request>();
        validator.RuleFor(request => request.Name).NotEmpty();

        var filter = new ValidationFilter<Request>(validator);
        var context = EndpointFilterInvocationContext.Create(new DefaultHttpContext(), new Request(name));
        var result = await filter.InvokeAsync(context, _ => ValueTask.FromResult<object?>("accepted"));

        if (valid)
        {
            Assert.Equal("accepted", result);
            return;
        }

        var problem = Assert.IsType<ValidationProblem>(result);
        Assert.Equal(400, problem.StatusCode);
        Assert.Contains("Name", problem.ProblemDetails.Errors.Keys);
        Assert.Equal("validation_error", problem.ProblemDetails.Extensions["code"]);
    }
}
