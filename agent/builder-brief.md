# Builder implementation brief

Implement the availability release in the existing Hive Concierge agent using the configured free Luna model. Keep the agent in Preview until the owner authorizes publication.

1. Add the reference [search adapter](search-availability.ts) to the existing custom backend tool implementation. Register `searchHiveLavenderAvailability` using the same mechanism used for the fixed REST probe. Use the input fields and allowed equipment codes from the [integration specification](../docs/agentplace-spec.md).
2. Construct the tool configuration from server-side `HIVE_API_BASE_URL` and `AGENTPLACE_API_TOKEN`. Verify presence without returning their values. Use only the approved HTTPS origin. The tool keeps the URL, token and location outside the model-controlled inputs.
3. Configure Luna to ask for missing date, time or party size, then call the tool and use its response. Use the existing card component and preserve tool-returned room IDs, hourly rates, interval totals and ordering. Update the surface when the visitor changes search criteria. Keep the demo notice visible and say that hourly rates and interval totals exclude GST.
4. For an empty response, suggest changing one useful criterion. For invalid inputs, prompt for a correction. For unavailable results, tell the visitor the check failed and offer to retry. Disable fallback fixture cards and booking actions on the customer surface.
5. Record evidence for cases A1–A7 after the approved API ingress and Preview secret exist. Report the configured model, tool call count, external HTTP status and visible outcome. Redact API tokens, raw session IDs and transport details. Treat published verification as a separate run because Preview environment settings may not carry over.
