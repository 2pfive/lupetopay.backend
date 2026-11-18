import { environment_type } from "../generated/prisma/enums";

export interface CreateUserDTO {
    email: string;
    firstname: string;
    lastname: string;
    telephone: string;
    password: string;
    role?:AdminRoles
}


export type AdminRoles='super_admin' | 'admin' | 'support'

export type AccountTYpe='administrator' | 'client'

export interface CreateWorkspaceDTO{
    name:string;
    onwer_id:string
}

export interface CreateWorkspaceWithMembersDTO {
    name: string;
    owner_id: string;
    members?: WorkspaceMemberInvitationInput[];
}

export interface WorkspaceMemberInvitationInput {
    email: string;
    role: string;
}

export interface GoogleAuthDTO {
    id_token: string;
}

export interface CreateApiKeyDTO{
    credentials_name?:string;
    environnement?:environment_type,
    /** Durée de validité en jours. 0 ou absent = n'expire jamais. */
    expires_in_days?:number,
    application_id:string
}

export interface VerifyApiKeyDTO {
    key: string;
    secret: string;
}

export interface AcceptInvitationDTO {
    firstname?: string;
    lastname?: string;
    telephone?: string;
    password?: string;
}

export interface WorkspaceInvitationDTO{
    account_id?:string;
    email:string;    // email du membre à ajouter
    workspace_id:string;
    role:string;
    inviter_id:string // id du membre qui crée l'invitation
}

