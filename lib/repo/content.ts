import { store, type ProjectInput, type TeamMemberInput } from "@/lib/data";

export const listTeamMembers = () => store().listTeam();
export const createTeamMember = (data: TeamMemberInput) => store().createTeamMember(data);
export const updateTeamMember = (id: string, data: TeamMemberInput) => store().updateTeamMember(id, data);
export const deleteTeamMember = (id: string) => store().deleteTeamMember(id);

export const listProjects = () => store().listProjects();
export const createProject = (data: ProjectInput) => store().createProject(data);
export const updateProject = (id: string, data: ProjectInput) => store().updateProject(id, data);
export const deleteProject = (id: string) => store().deleteProject(id);

export const createContactMessage = (data: { name: string; email: string; message: string }) => store().createMessage(data);
export const listContactMessages = () => store().listMessages();
export const countUnreadMessages = () => store().countUnreadMessages();
export const setMessageRead = (id: string, read: boolean) => store().setMessageRead(id, read);
export const deleteContactMessage = (id: string) => store().deleteMessage(id);
