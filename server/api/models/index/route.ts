import { ApiResponse } from "@/server/http";
import {
  getModelsConfigPath,
  listProviderSummaries,
} from "@/lib/models-config-store";
import { describeCredentialSource, listProvidersWithCredentials } from "@/lib/provider-secret";
import type {
  ModelsConfigResponse,
  ProviderSummaryResponse,
} from "@/lib/api-types";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const credentialProviders = await listProvidersWithCredentials();
    const summary = listProviderSummaries(credentialProviders);
    const providers: ProviderSummaryResponse[] = await Promise.all(
      summary.providers.map(async (entry) => ({
        name: entry.name,
        baseUrl: entry.baseUrl,
        api: entry.api,
        auth: entry.auth,
        hasApiKey: entry.hasApiKey,
        discovery: entry.discovery,
        models: entry.models,
        modelCount: entry.modelCount,
        isBuiltin: entry.isBuiltin,
        credentialSource: entry.hasApiKey
          ? await describeCredentialSource(entry.name).catch(() => undefined)
          : undefined,
      })),
    );

    const body: ModelsConfigResponse = {
      providers,
      defaultModel: summary.defaultModel,
      modelsConfigPath: getModelsConfigPath(),
    };
    return ApiResponse.json(body);
  } catch (cause) {
    return ApiResponse.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 500 },
    );
  }
}