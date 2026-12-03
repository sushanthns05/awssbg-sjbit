import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export function listTeamMembers() {
  return prisma.teamMember.findMany({ orderBy: [{ team: "asc" }, { order: "asc" }, { name: "asc" }] });
}
export function countActiveMembers() {
  return prisma.teamMember.count({ where: { vacant: false } });
}
export function getTeamMember(id: string) {
  return prisma.teamMember.findUnique({ where: { id } });
}
export function createTeamMember(data: Prisma.TeamMemberCreateInput) {
  return prisma.teamMember.create({ data });
}
export function updateTeamMember(id: string, data: Prisma.TeamMemberUpdateInput) {
  return prisma.teamMember.update({ where: { id }, data });
}
export function deleteTeamMember(id: string) {
  return prisma.teamMember.delete({ where: { id } });
}

export function listProjects() {
  return prisma.project.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] });
}
export function listFeaturedProjects(take = 3) {
  return prisma.project.findMany({ where: { featured: true }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], take });
}
export function countRealProjects() {
  return prisma.project.count({ where: { placeholder: false } });
}
export function getProject(id: string) {
  return prisma.project.findUnique({ where: { id } });
}
export function createProject(data: Prisma.ProjectCreateInput) {
  return prisma.project.create({ data });
}
export function updateProject(id: string, data: Prisma.ProjectUpdateInput) {
  return prisma.project.update({ where: { id }, data });
}
export function deleteProject(id: string) {
  return prisma.project.delete({ where: { id } });
}

export function createContactMessage(data: { name: string; email: string; message: string }) {
  return prisma.contactMessage.create({ data });
}
export function listContactMessages() {
  return prisma.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
}
export function countUnreadMessages() {
  return prisma.contactMessage.count({ where: { read: false } });
}
export function setMessageRead(id: string, read: boolean) {
  return prisma.contactMessage.update({ where: { id }, data: { read } });
}
export function deleteContactMessage(id: string) {
  return prisma.contactMessage.delete({ where: { id } });
}
