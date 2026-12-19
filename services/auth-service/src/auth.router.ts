import { Router } from "express";
import { AuthControllers } from "./auth.controller";
import { apiKeyController } from "./api-keys/controller";
import adminManagementRouter from "./admin-management/admin-management.router";
import securityRouter from "./security/security.router";
import internalRouter from "./internal.router";
import notificationRouter from "./notifications/notification.router";

const router = Router()
const controller = new AuthControllers()

// routes adminstrateurs 
router.post('/admin/register', controller.createAdminController)
router.post('/admin/login', controller.loginController)
router.post('/admin/refresh', controller.refreshTokenController)
router.post("/admin/refresh-access", controller.refreshAccessTokenController)
router.patch("/admin/status", controller.updateAdminStatusController)
router.get('/admin/me', controller.getCurrentUser)
// même traitement que /client/logout : révocation du refresh token + effacement des cookies
router.post('/admin/logout', controller.logoutController)
router.get('/admin/workspace', controller.getAllWorkspaces)
router.get('/admin/workspace/:workspace_id', controller.getWorkspaceById)
router.delete('/admin/workspace/:workspace_id', controller.deleteWorkspace)


// routes client API
router.post("/client/register", controller.createClientController)
router.post("/client/login", controller.loginClientController)
router.post("/client/google", controller.loginWithGoogleController)
router.patch("/client/status", controller.updateClientStatusController)
router.get('/client/me', controller.getCurrentUser)
router.get('/client/me/profile-lock', controller.getProfileLock)
router.patch('/client/me/profile', controller.updateClientProfile)
router.put('/client/me/avatar', controller.updateAvatarController)
router.delete('/client/me/avatar', controller.updateAvatarController)
router.post('/client/workspace', controller.createWorkspace)
router.get('/client/workspaces', controller.listMyWorkspaces)
router.post('/client/workspace/switch', controller.switchWorkspace)
router.post('/client/workspace/with-members', controller.createWorkspaceWithMembers)
router.post('/client/workspace/member', controller.addUserToWorkspace)
router.get('/client/workspace/:workspace_id/invitations', controller.getWorkspaceInvitations)
router.get('/client/workspace/owner/:account_id', controller.getWorkspaceByOwnerId)
router.get('/client/workspace/:workspace_id', controller.getWorkspaceById)
router.delete('/client/workspace/:workspace_id/member/:account_id', controller.removeUserFromWorkspace)
router.get('/client/verify/:account_id', controller.clientExistsController)
router.post('/client/workspace/invitation', controller.inviteMemberToWorkspace)
router.delete('/client/workspace/:workspace_id/invitations/:invitation_id', controller.cancelWorkspaceInvitation)
router.post('/client/logout', controller.logoutController)

// gestion des mots de passe (admin/client)
router.post("/change-password/request-code", controller.requestPasswordChangeCodeController);
router.patch("/change-password", controller.changePasswordController);
router.post("/reset-password", controller.resetPasswordController);
router.patch("/force-change-password", controller.forceChangeTemporaryPasswordController);


// API KEYS

router.post('/api-keys', apiKeyController.createApiKeys)
// le marchand échange sa paire key/secret contre le token qui autorise les appels à l'API de paiement
router.post('/api-keys/token', apiKeyController.generatePaymentToken)
// ancienne route, conservée telle quelle pour les intégrations existantes (même traitement que /api-keys/token)
router.post('/api-keys/verify', apiKeyController.verifyApiKey)
router.patch('/api-keys/:id/revoke', apiKeyController.revokeApiKey)
router.delete('/api-keys/:id', apiKeyController.deleteApiKey)
router.get('/api-keys/app/:application_id', apiKeyController.getApiKeysFromApp)
router.delete('/api-keys/app/:application_id', apiKeyController.deleteApiKeysFromApp)


// Invitations Workspace (publiques : le token reçu par email fait foi).
// Volontairement hors du préfixe /client/workspace, protégé par requireAuth
// au niveau du gateway, car la personne invitée n'a pas forcément de compte.
router.get('/client/invitations/:token', controller.getInvitationPreview)
router.post('/client/invitations/:token/accept', controller.acceptInvitation)
router.post('/client/invitations/:token/decline', controller.declineInvitation)

// Console d'administration : comptes admin, rôles, permissions, journal de sécurité
router.use(adminManagementRouter)
router.use(securityRouter)
router.use(internalRouter)
router.use(notificationRouter)

export default router
