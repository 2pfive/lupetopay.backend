export class TemplateEngineService {

    render(
        template: string,
        variables: Record<string, unknown>,
    ): string {

        return template.replace(
            /{{\s*(\w+)\s*}}/g,
            (_, key: string) => {

                const value = variables[key];

                if (value === undefined || value === null) {
                    return "";
                }

                return String(value);

            },
        );

    }

    extractVariables(template: string): string[] {

        const regex = /{{\s*(\w+)\s*}}/g;

        const variables = new Set<string>();

        let match: RegExpExecArray | null;

        while ((match = regex.exec(template)) !== null) {
            variables.add(match[1]);
        }

        return [...variables];

    }

    validate(
        template: string,
        variables: Record<string, unknown>,
    ): boolean {

        const required = this.extractVariables(template);

        return required.every(
            variable => variable in variables,
        );

    }

}