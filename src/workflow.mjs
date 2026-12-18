import {
  defineWorkflow,
  agentStep,
  inputStep,
  outputStep,
  OmegaRuntime,
  AgentWorkflowRunner,
  ProviderRegistry,
} from '@future-agi/omega-core';

export function buildCrew(model, onEvent, { writePin = false } = {}) {
  const firstSpec = {
    id: 'diagnose',
    name: 'Node runtime version compatibility reviewer',
    instructions: `Classify the Node version. Output exactly one word, UPGRADE when the current version is below the minimum, KEEP otherwise. No explanation or code. Current version: {{input.current}}. Minimum version: {{input.minimum}}. Your one-word classification:`,
    model: model.id,
    tools: [],
  };

  const secondSpec = {
    id: 'repair',
    name: writePin ? 'Node pin file writer' : 'Recommend a single version',
    instructions: writePin
      ? `Write the entire {{input.file}} file. Diagnosis: {{nodes.diagnose.content}}. Choose one numeric string. KEEP means {{input.current}} and UPGRADE means {{input.minimum}}. Return only the version number with no explanation. The minimum release to use on upgrade is {{input.minimum}}. File contents:`
      : `Classify the repair. Output exactly one word, UPGRADE to pin the minimum if the current version is below it, KEEP to preserve a compatible pin. No explanation or code. Current version: {{input.current}}. Minimum version: {{input.minimum}}. Diagnosis is {{nodes.diagnose.content}}. Your one-word selection:`,
    model: model.id,
    tools: [],
  };

  const workflow = defineWorkflow({
    id: writePin ? 'nightguard-pin-writer-v1' : 'nightguard',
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
