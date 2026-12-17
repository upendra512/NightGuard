import {
  defineWorkflow,
  agentStep,
  inputStep,
  outputStep,
  OmegaRuntime,
  AgentWorkflowRunner,
  ProviderRegistry,
} from '@future-agi/omega-core';

export function buildCrew(model, onEvent) {
  const firstSpec = {
    id: 'diagnose',
    name: 'Node runtime version compatibility reviewer',
    instructions: `Classify the Node version. Output exactly one word, UPGRADE when the current version is below the minimum, KEEP otherwise. No explanation or code. Current version: {{input.current}}. Minimum version: {{input.minimum}}. Your one-word classification:`,
    model: model.id,
    tools: [],
  };

  const secondSpec = {
    id: 'repair',
    name: 'Recommend a single version',
    instructions: `If diagnosis is UPGRADE, return the exact minimum version. If KEEP, return the current version. Otherwise return INVALID. Diagnosis: {{nodes.diagnose.content}}. Current: {{input.current}}. Minimum: {{input.minimum}}. Output only a single version number like 1.2.3 without formatting or explanation.`,
    model: model.id,
    tools: [],
  };

  const workflow = defineWorkflow({
    id: 'nightguard',
    name: 'NightGuard',
    steps: [
      inputStep(),
      agentStep('diagnose', firstSpec, { input: firstSpec.instructions }),
      agentStep('repair', secondSpec, { input: secondSpec.instructions }),
      outputStep('final', { inputFrom: 'nodes.repair.content' }),
    ],
  }).workflow;

  const runtime = new OmegaRuntime({ providers: new ProviderRegistry().register(model) });

  const runner = new AgentWorkflowRunner({ runtime, agents: [firstSpec, secondSpec], onEvent });

  return { runner, workflow };
}
