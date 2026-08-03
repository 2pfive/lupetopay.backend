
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

export interface GoogleAuthDTO {
    id_token: string;
}