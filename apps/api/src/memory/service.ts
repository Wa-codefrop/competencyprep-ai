import type {
  MemoryCreate,
  PersonalMemory,
  EvidenceInput,
  MemoryTopicDetail,
  MemoryRecommendationInput,
} from '@competencyprep/contracts';
import type { CurriculumCatalogue } from '../learning/catalogue.js';
import { ApiError } from '../domain.js';
import type { MemoryRepository } from './repository.js';
import { selectedCourses, buildMemoryView, validatePersonal } from './topology.js';
import { emptyMemory } from './progress.js';
import { todayInZone } from '../roadmaps/calendar.js';

export function memoryService(
  repository: MemoryRepository,
  catalogue: CurriculumCatalogue,
  now = () => new Date(),
) {
  const context = async (uid: string, id: string) => {
    const map = await repository.get(uid, id);
    return { map, curriculum: await catalogue.get(map.curriculum.id, map.curriculum.version) };
  };
  const view = async (uid: string, id: string) => {
    const { map, curriculum } = await context(uid, id);
    const [states, policy] = await Promise.all([repository.states(uid, id), repository.policy()]);
    return { view: buildMemoryView(map, curriculum, states, policy, now()), states };
  };
  return {
    list: (uid: string) => repository.list(uid),
    policy: () => repository.policy(),
    publishPolicy: repository.publishPolicy.bind(repository),
    async create(uid: string, id: string, input: MemoryCreate) {
      const curriculum = await catalogue.get(input.curriculum.id, input.curriculum.version);
      selectedCourses(input, curriculum);
      const first = selectedCourses(input, curriculum)[0]!.topics[0]!.id;
      validatePersonal(
        { ...input, id, revision: 0, createdAt: now().toISOString() },
        curriculum,
        new Map(),
        first,
        emptyMemory().personal,
        todayInZone(now(), input.timeZone),
      );
      return repository.create(uid, { ...input, id, revision: 0, createdAt: now().toISOString() });
    },
    rename: (uid: string, id: string, expectedRevision: number, title: string) =>
      repository.rename(uid, id, expectedRevision, title),
    async get(uid: string, id: string) {
      return (await view(uid, id)).view;
    },
    async analyticsSource(uid: string, id: string) {
      const loaded = await view(uid, id);
      return {
        view: loaded.view,
        sessions: [...loaded.states.values()].flatMap((state) => state.personal.studySessions),
      };
    },
    async detail(uid: string, id: string, topicId: string): Promise<MemoryTopicDetail> {
      const { view: map, states } = await view(uid, id),
        node = map.nodes.find((n) => n.kind === 'topic' && n.id === topicId);
      if (!node) throw new ApiError(404, 'NOT_FOUND', 'Memory topic not found in this version.');
      const course = map.nodes.find((n) => n.kind === 'subject' && n.courseId === node.courseId)!;
      const sourceIds = new Set(
        map.edges
          .filter(
            (e) =>
              (e.target === node.id || e.target === course.id) &&
              (e.kind === 'prerequisite' || e.kind === 'mastery-prerequisite'),
          )
          .map((e) => e.source),
      );
      const relatedIds = new Set(
        map.edges
          .filter((e) => e.kind === 'related' && (e.source === node.id || e.target === node.id))
          .map((e) => (e.source === node.id ? e.target : e.source)),
      );
      return {
        node,
        state: states.get(topicId) ?? emptyMemory(),
        prerequisites: map.nodes.filter((n) => sourceIds.has(n.id)),
        related: map.nodes.filter((n) => relatedIds.has(n.id)),
        exercises: [
          `Explain “${node.name}” in your own words.`,
          `Construct a small example and a boundary case for “${node.name}”.`,
        ],
        aiRecommendations: (states.get(topicId)?.recommendations ?? []).map(
          (r) => `${r.text} (AI: ${r.providerId} / ${r.model})`,
        ),
      };
    },
    async replacePersonal(
      uid: string,
      id: string,
      topicId: string,
      revision: number,
      personal: PersonalMemory,
      clearRecommendations = false,
    ) {
      const { curriculum } = await context(uid, id);
      return repository.replacePersonal(
        uid,
        id,
        topicId,
        revision,
        personal,
        (map, states) =>
          validatePersonal(
            map,
            curriculum,
            states,
            topicId,
            personal,
            todayInZone(now(), map.timeZone),
          ),
        clearRecommendations,
      );
    },
    clearPersonal(uid: string, id: string, topicId: string, revision: number) {
      return this.replacePersonal(uid, id, topicId, revision, emptyMemory().personal, true);
    },
    history: (uid: string, id: string, cursor?: string) => repository.history(uid, id, cursor),
    async evidence(uid: string, id: string, topicId: string, cursor?: string) {
      const { map, curriculum } = await context(uid, id);
      if (!selectedCourses(map, curriculum).some((c) => c.topics.some((t) => t.id === topicId)))
        throw new ApiError(404, 'NOT_FOUND', 'Memory topic not found.');
      return repository.evidence(uid, id, topicId, cursor);
    },
    async recordRecommendation(
      uid: string,
      id: string,
      topicId: string,
      expectedRevision: number,
      input: MemoryRecommendationInput,
    ) {
      const { map, curriculum } = await context(uid, id);
      if (!selectedCourses(map, curriculum).some((c) => c.topics.some((t) => t.id === topicId)))
        throw new ApiError(
          404,
          'NOT_FOUND',
          'Recommendation topic does not belong to this version.',
        );
      return repository.recordRecommendation(uid, id, topicId, expectedRevision, input);
    },
    async recordEvidence(uid: string, id: string, topicId: string, input: EvidenceInput) {
      const { map, curriculum } = await context(uid, id);
      if (!selectedCourses(map, curriculum).some((c) => c.topics.some((t) => t.id === topicId)))
        throw new ApiError(404, 'NOT_FOUND', 'Graded topic does not belong to this map version.');
      return repository.recordEvidence(uid, id, topicId, input);
    },
  };
}
export type MemoryService = ReturnType<typeof memoryService>;
