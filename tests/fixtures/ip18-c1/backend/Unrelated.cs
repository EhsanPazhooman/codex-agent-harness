namespace ProfileFixture;

public static class StockSummary
{
    public static int Available(int onHand, int reserved) => onHand - reserved;
}
