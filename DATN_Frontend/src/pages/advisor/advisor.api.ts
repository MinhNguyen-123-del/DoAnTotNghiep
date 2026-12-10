import api from '../../services/api';
import type { ApiResponse } from '../../types';
import type { AdvisorClass, AdvisorProfile, AdvisorStudent } from './advisor.types';
export const advisorApi={
 profile: async()=> (await api.get<ApiResponse<AdvisorProfile>>('/advisors/me')).data.data,
 classes: async()=> (await api.get<ApiResponse<AdvisorClass[]>>('/advisors/me/classes')).data.data,
 students: async(params:Record<string,string>)=> (await api.get<ApiResponse<AdvisorStudent[]>>('/advisors/me/students',{params})).data.data,
};
