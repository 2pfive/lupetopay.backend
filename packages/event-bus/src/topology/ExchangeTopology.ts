import { EXCHANGES } from "../constants/exchanges.js";

export class ExchangeTopology {

    static getAll() {

        return [

            {

                name: EXCHANGES.MAIN,

                type: "topic",

                durable: true,

            },

        ];

    }

}