import {enterprisePlan,enterpriseGrants} from "./enterprise.ts";
import { CLOUD_ORIGINS } from "./protocol.ts";
import { deploymentCloud } from "./runtime.ts";
import { cloudRequest, cloudRoute } from "./service.ts";

const cargoHandler = {
  fetch(request: Request) {
    const url=new URL(request.url);
    if(url.pathname==="/api/v1/plan")return enterprisePlan(request,deploymentCloud(),enterpriseGrants(process.env.CARGOFIT_ENTERPRISE_CLIENTS));
    const route = cloudRoute(url);
    return cloudRequest(request, route, deploymentCloud(), CLOUD_ORIGINS);
  },
};

export default cargoHandler;
