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
    instructions: `Classify the repair. Output exactly one word, MINIMUM if the diagnosis is UPGRADE and the current version is below the minimum, CURRENT if the installed version meets the requirement. No explanation or code. Current version: {{input.current}}. Minimum version: {{input.minimum}}. Diagnosis is {{nodes.diagnose.content}}. Your one-word selection:`,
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
