using LedgerPulse.Domain.Services;

namespace LedgerPulse.UnitTests;

public sealed class BillingCalculatorTests
{
    [Fact]
    public void Calculate_UnderQuota_ReturnsZeroOverage()
    {
        var result = BillingCalculator.Calculate(
            basePriceCents: 49900,
            totalEvents: 8650,
            includedEvents: 10000,
            overagePerThousandCents: 1500);

        Assert.Equal(0, result.OverageEvents);
        Assert.Equal(0, result.OverageAmountCents);
        Assert.Equal(49900, result.TotalAmountCents);
    }

    [Fact]
    public void Calculate_ExactQuota_ReturnsZeroOverage()
    {
        var result = BillingCalculator.Calculate(
            basePriceCents: 49900,
            totalEvents: 10000,
            includedEvents: 10000,
            overagePerThousandCents: 1500);

        Assert.Equal(0, result.OverageEvents);
        Assert.Equal(0, result.OverageAmountCents);
        Assert.Equal(49900, result.TotalAmountCents);
    }

    [Theory]
    [InlineData(10001, 10000, 1500, 1, 1500)]
    [InlineData(11000, 10000, 1500, 1000, 1500)]
    [InlineData(11001, 10000, 1500, 1001, 3000)]
    [InlineData(53400, 50000, 1000, 3400, 4000)]
    public void Calculate_Overage_RoundsUpPerThousandEvents(
        int totalEvents,
        int includedEvents,
        int ratePerThousand,
        int expectedOverageEvents,
        int expectedOverageCents)
    {
        var result = BillingCalculator.Calculate(
            basePriceCents: 149900,
            totalEvents: totalEvents,
            includedEvents: includedEvents,
            overagePerThousandCents: ratePerThousand);

        Assert.Equal(expectedOverageEvents, result.OverageEvents);
        Assert.Equal(expectedOverageCents, result.OverageAmountCents);
        Assert.Equal(149900 + expectedOverageCents, result.TotalAmountCents);
    }

    [Fact]
    public void Calculate_NegativeInputs_ThrowsArgumentOutOfRangeException()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            BillingCalculator.Calculate(-1, 100, 1000, 1500));
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            BillingCalculator.Calculate(49900, -5, 1000, 1500));
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            BillingCalculator.Calculate(49900, 100, -1, 1500));
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            BillingCalculator.Calculate(49900, 100, 1000, -10));
    }

    [Theory]
    [InlineData(8650, 10000, 86.5)]
    [InlineData(53400, 50000, 106.8)]
    [InlineData(0, 10000, 0.0)]
    [InlineData(500, 0, 0.0)]
    public void CalculateQuotaUtilizationPercent_ComputesRoundedPercentage(
        int totalEvents,
        int includedEvents,
        double expectedPercent)
    {
        var percent = BillingCalculator.CalculateQuotaUtilizationPercent(totalEvents, includedEvents);
        Assert.Equal(expectedPercent, percent);
    }
}
