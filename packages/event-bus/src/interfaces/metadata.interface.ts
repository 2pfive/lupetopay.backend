export interface EventMetadata {

    contentType: string;

    priority: number;

    retryCount: number;

    ttl?: number;

    persistent: boolean;

}