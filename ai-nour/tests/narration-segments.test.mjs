import assert from 'node:assert/strict';
import test from 'node:test';
import { PROJECTS } from '../../src/data/projects.js';
import { narrationSegment, navigationSegment, stepSelection } from '../../src/ai-nour/narration-segments.js';

test('prepared surfaces get one audible-boundary pointer only while rendered', () => {
  for (const section of ['home', 'me', 'brain', 'journey', 'projects', 'contact']) {
    const id = `section:${section}`;
    assert.deepEqual(navigationSegment([{ type: 'navigate', section }], [{ id, visible: true }]), [{ type: 'pointToElement', targetId: id }]);
    assert.deepEqual(navigationSegment([{ type: 'navigate', section }], [{ id, visible: false }]), []);
  }
  assert.deepEqual(navigationSegment([{ type: 'openJourneyChapter', chapterId: 'sales' }], [{ id: 'journey-chapter:sales', visible: true }]),
    [{ type: 'pointToElement', targetId: 'journey-chapter:sales' }]);
});

test('all project segments point to the narrated target and only use existing graph edges', () => {
  assert.equal(PROJECTS.length, 5);
  for (const project of PROJECTS) {
    assert.equal(narrationSegment(project, null, 'problem')[0].targetId, `project-overview:${project.id}:challenges`);
    assert.equal(narrationSegment(project, null, 'contribution')[0].targetId, `project-contribution:${project.id}`);
    for (const [index, node] of project.flow.nodes.entries()) {
      const selected = stepSelection(project, node, index + 1, project.flow.nodes.length);
      const actions = narrationSegment(project, node.id);
      assert.equal(actions[1].targetId, selected[1].targetId);
      for (const action of actions) {
        if (action.type === 'traceConnection') assert.ok(project.flow.connections.some(({ from, to }) => from === action.from && to === action.to));
        if (action.type === 'traceWorkflow') for (const from of action.nodeIds.slice(1)) {
          assert.ok(project.flow.connections.some((edge) => edge.from === from && edge.to === node.id));
        }
      }
    }
  }
});
