"""Separate manually supplied arrays, no registered cohort seeds."""
import json
from pathlib import Path
import numpy as np
from run_study import fit,population
from check_study import independent_fit,check_population
y=np.array([1,2,0,3,1,4,-1,2,0,3,2,-2.]);b=np.array([0,1,1,2,0,3,-2,1,2,0,1,-1.]);a=np.array([2,0,1,-1,3,2,0,4,-2,1,2,0.]);n=5
for aux in [[b],[b,a]]:
 v=fit(y,aux,n);x,se,initial,condition=independent_fit(y,aux,n);assert np.allclose(v['beta'],x);assert np.isclose(v['se'],se)
 translated=fit(y+4,[z+7 for z in aux],n);assert np.isclose(translated['theta'],v['theta']+4)
for rho in [0,.8]:
 for delta in [0,.5,1]:check_population(rho,delta,population(rho,delta))
try:fit(y,[np.ones(len(y))],n)
except (AssertionError,np.linalg.LinAlgError):pass
else:raise AssertionError('Singular fixture did not fail')
Path('qa/preflight.json').write_text(json.dumps({'passed':True,'separate_fixture_fits':2,'population_cubature_checks':6,'translation_checks':2,'singular_fixture_stopped':True},indent=2)+'\n');print('Separate preflight passed')
