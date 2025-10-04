import 'dotenv/config';

// Simple test script to manually assign tasks to agents
async function testAgents() {
  const observabilityUrl = 'http://localhost:3770';

  console.log('🧪 Testing agent task assignment...\n');

  // Check if agents are registered
  console.log('1️⃣ Checking agent status...');
  const statusResponse = await fetch(`${observabilityUrl}/agents`);
  const statusData = await statusResponse.json();
  console.log(`Found ${statusData.count} agents:\n`);
  statusData.agents.forEach((agent: any) => {
    console.log(`  - ${agent.id} (${agent.role}): ${agent.state}`);
  });

  console.log('\n2️⃣ Assigning task to backend-agent...');
  await fetch(`${observabilityUrl}/agents/update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      agentId: 'backend-agent',
      state: 'working',
      currentTask: 'Create a REST API endpoint for user authentication with JWT token generation',
    }),
  });
  console.log('✅ Backend task assigned');

  await new Promise(resolve => setTimeout(resolve, 1000));

  console.log('\n3️⃣ Assigning task to frontend-agent...');
  await fetch(`${observabilityUrl}/agents/update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      agentId: 'frontend-agent',
      state: 'working',
      currentTask: 'Design a responsive navigation bar component with mobile menu toggle',
    }),
  });
  console.log('✅ Frontend task assigned');

  console.log('\n📊 Check the dashboard at: http://localhost:3770/dashboard');
  console.log('👀 Watch the agent terminal windows for activity!\n');
}

testAgents().catch(console.error);
