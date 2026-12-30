namespace LedgerPulse.Domain.Services;

public sealed record BillingSummary(
    int BaseAmountCents,
    int TotalEvents,
    int IncludedEvents,
    int OverageEvents,
    int OverageAmountCents,
    int TotalAmountCents);

public static class BillingCalculator
{
    public static BillingSummary Calculate(
        int basePriceCents,
        int totalEvents,
        int includedEvents,
        int overagePerThousandCents)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(basePriceCents);
        ArgumentOutOfRangeException.ThrowIfNegative(totalEvents);
        ArgumentOutOfRangeException.ThrowIfNegative(includedEvents);
        ArgumentOutOfRangeException.ThrowIfNegative(overagePerThousandCents);

        var overageEvents = Math.Max(0, totalEvents - includedEvents);
        var overageUnits = overageEvents == 0
            ? 0
            : (int)Math.Ceiling(overageEvents / 1000.0);
        var overageAmountCents = checked(overageUnits * overagePerThousandCents);
        var totalAmountCents = checked(basePriceCents + overageAmountCents);

        return new BillingSummary(
            BaseAmountCents: basePriceCents,
            TotalEvents: totalEvents,
            IncludedEvents: includedEvents,
            OverageEvents: overageEvents,
            OverageAmountCents: overageAmountCents,
            TotalAmountCents: totalAmountCents);
    }

    public static double CalculateQuotaUtilizationPercent(int totalEvents, int includedEvents)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(totalEvents);
        if (includedEvents <= 0)
        {
            return 0;
        }

        return Math.Round((double)totalEvents / includedEvents * 100.0, 1, MidpointRounding.AwayFromZero);
    }
}
