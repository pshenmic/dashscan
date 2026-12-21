import { FastifyRequest, FastifyReply } from 'fastify';
import AssistantService, { HistoryMessage } from '../ai/AssistantService';

export default class AssistantController {
  private assistantService: AssistantService;

  constructor(assistantService: AssistantService) {
    this.assistantService = assistantService;
  }

  assistant = async (request: FastifyRequest<{ Body: { query: string; history?: HistoryMessage[] } }>, reply: FastifyReply): Promise<void> => {
    const { query, history } = request.body;
    return reply.send({ answer: await this.assistantService.search(query, history) });
  };
}
